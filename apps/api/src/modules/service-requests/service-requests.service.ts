import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProviderVerificationStatus,
  ServiceRequestStatus,
  UserStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { validateServiceRequestDetails } from '../../../../../packages/shared/schemas/service-details';
import { PrismaService } from '../../database/prisma.service';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import { SmtpMailerService } from '../saved-searches/smtp-mailer.service';
import { S3StorageService } from '../storage/storage.service';
import {
  CreateServiceRequestDto,
  CreateServiceRequestPhotoUploadDto,
  UpdateNotificationPreferencesDto,
} from './service-requests.dto';

function matchesArea(serviceAreas: string[], areaName: string): boolean {
  if (serviceAreas.length === 0) return true;
  const normalizedTarget = areaName.trim().toLowerCase();
  return serviceAreas.some(
    (area) => area.trim().toLowerCase() === normalizedTarget,
  );
}

@Injectable()
export class ServiceRequestsService {
  private readonly logger = new Logger(ServiceRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
    private readonly mailer: SmtpMailerService,
  ) {}

  async createPhotoUploadUrl(
    userId: string,
    dto: CreateServiceRequestPhotoUploadDto,
  ) {
    const ext =
      dto.contentType === 'image/png'
        ? 'png'
        : dto.contentType === 'image/webp'
          ? 'webp'
          : 'jpg';
    const key = `service-requests/${userId}/${randomUUID()}.${ext}`;
    const uploadUrl = await this.storage.createPrivateUploadUrl(
      key,
      dto.contentType,
      dto.sizeBytes,
    );
    return { key, uploadUrl };
  }

  async create(userId: string, dto: CreateServiceRequestDto) {
    const category = await this.prisma.serviceCategory.findFirst({
      where: { slug: dto.categorySlug.toLowerCase(), active: true },
      select: { id: true, slug: true, nameEn: true },
    });
    if (!category) {
      throw new BadRequestException('Select an active service category');
    }

    if (dto.propertyId) {
      const property = await this.prisma.property.findFirst({
        where: { id: dto.propertyId, deletedAt: null },
        select: { id: true },
      });
      if (!property) throw new NotFoundException('Property not found');
    }

    const validatedDetails = validateServiceRequestDetails(
      category.slug,
      dto.details,
    );
    if (!validatedDetails.success) {
      throw new BadRequestException(
        `Invalid ${category.slug} details: ${validatedDetails.error}`,
      );
    }

    const photoKeys = (dto.photoKeys ?? []).filter((key) =>
      key.startsWith(`service-requests/${userId}/`),
    );

    const request = await this.prisma.serviceRequest.create({
      data: {
        userId,
        categoryId: category.id,
        propertyId: dto.propertyId ?? null,
        description: dto.description,
        address: dto.address,
        areaName: dto.areaName,
        preferredDate: new Date(dto.preferredDate),
        budgetPkr: dto.budgetPkr ?? null,
        photoKeys,
        ...(validatedDetails.data
          ? { details: validatedDetails.data as Prisma.InputJsonValue }
          : {}),
      },
      select: {
        id: true,
        userId: true,
        propertyId: true,
        description: true,
        address: true,
        areaName: true,
        preferredDate: true,
        budgetPkr: true,
        status: true,
        createdAt: true,
        category: {
          select: { id: true, slug: true, nameEn: true, nameUr: true },
        },
      },
    });

    const candidateProviders = await this.prisma.providerProfile.findMany({
      where: {
        userId: { not: userId },
        verificationStatus: ProviderVerificationStatus.verified,
        categories: { has: category.slug },
        user: { status: UserStatus.active, deletedAt: null },
      },
      select: {
        userId: true,
        serviceAreas: true,
        user: { select: { email: true, name: true } },
      },
    });

    const matchingProviders = candidateProviders.filter((provider) =>
      matchesArea(provider.serviceAreas, dto.areaName),
    );

    if (matchingProviders.length > 0) {
      await this.prisma.notification.createMany({
        data: matchingProviders.map((provider) => ({
          userId: provider.userId,
          type: 'service_request.created',
          title: `New ${category.nameEn} request in ${dto.areaName}`,
          body: dto.description.slice(0, 240),
          entityType: 'service_request',
          entityId: request.id,
        })),
      });

      await Promise.all(
        matchingProviders.map(async (provider) => {
          if (!provider.user.email) return;
          try {
            await this.mailer.sendText(
              provider.user.email,
              `New ${category.nameEn} service request in ${dto.areaName}`,
              `Hello ${provider.user.name ?? 'Provider'},\n\nA new ${category.nameEn} request was posted in ${dto.areaName}.\n\nDetails: ${dto.description}\nPreferred date: ${request.preferredDate.toISOString()}\n\nSign in to send a quote.`,
            );
          } catch {
            this.logger.warn(
              `Failed to send service request email for request ${request.id}`,
            );
          }
        }),
      );
    }

    return {
      ...request,
      notifiedProviderCount: matchingProviders.length,
    };
  }

  async listMine(userId: string, query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 20;
    const rows = await this.prisma.serviceRequest.findMany({
      where: {
        userId,
        ...(query.cursor ? { id: { gt: query.cursor } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        description: true,
        address: true,
        areaName: true,
        preferredDate: true,
        budgetPkr: true,
        status: true,
        createdAt: true,
        category: { select: { slug: true, nameEn: true, nameUr: true } },
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page,
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async listMatchingForProvider(userId: string, query: ListPropertiesQueryDto) {
    const provider = await this.prisma.providerProfile.findUnique({
      where: { userId },
      select: {
        verificationStatus: true,
        categories: true,
        serviceAreas: true,
      },
    });
    if (
      !provider ||
      provider.verificationStatus !== ProviderVerificationStatus.verified ||
      provider.categories.length === 0
    ) {
      return { items: [], nextCursor: null };
    }

    const limit = query.limit ?? 20;
    const rows = await this.prisma.serviceRequest.findMany({
      where: {
        userId: { not: userId },
        status: {
          in: [ServiceRequestStatus.open, ServiceRequestStatus.quoted],
        },
        category: { slug: { in: provider.categories } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit * 2,
      select: {
        id: true,
        description: true,
        address: true,
        areaName: true,
        preferredDate: true,
        budgetPkr: true,
        status: true,
        createdAt: true,
        category: { select: { slug: true, nameEn: true, nameUr: true } },
      },
    });

    const matched = rows
      .filter((row) => matchesArea(provider.serviceAreas, row.areaName))
      .slice(0, limit);
    return { items: matched, nextCursor: null };
  }

  async getById(userId: string, requestId: string) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        userId: true,
        propertyId: true,
        description: true,
        address: true,
        areaName: true,
        preferredDate: true,
        budgetPkr: true,
        photoKeys: true,
        status: true,
        createdAt: true,
        category: {
          select: { id: true, slug: true, nameEn: true, nameUr: true },
        },
      },
    });
    if (!request) throw new NotFoundException('Service request not found');

    if (request.userId !== userId) {
      const provider = await this.prisma.providerProfile.findUnique({
        where: { userId },
        select: {
          verificationStatus: true,
          categories: true,
          serviceAreas: true,
        },
      });
      const isMatchingProvider =
        provider !== null &&
        provider.verificationStatus === ProviderVerificationStatus.verified &&
        provider.categories.includes(request.category.slug) &&
        matchesArea(provider.serviceAreas, request.areaName);

      if (!isMatchingProvider) {
        throw new ForbiddenException(
          'Only the request owner and matching verified providers can view this request',
        );
      }
    }

    const photoUrls = await Promise.all(
      request.photoKeys.map((key) =>
        this.storage.getPrivateObjectUrl(key, 300),
      ),
    );

    return {
      id: request.id,
      userId: request.userId,
      propertyId: request.propertyId,
      description: request.description,
      address: request.address,
      areaName: request.areaName,
      preferredDate: request.preferredDate,
      budgetPkr: request.budgetPkr,
      status: request.status,
      createdAt: request.createdAt,
      category: request.category,
      photoUrls,
    };
  }

  listNotifications(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 30,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        entityType: true,
        entityId: true,
        readAt: true,
        createdAt: true,
      },
    });
  }

  async markNotificationRead(userId: string, notificationId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { id: notificationId, updated: result.count > 0 };
  }

  async markAllNotificationsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { markedCount: result.count };
  }

  async getNotificationPreferences(userId: string) {
    const existing = await this.prisma.notificationPreference.findUnique({
      where: { userId },
      select: {
        inAppEnabled: true,
        emailEnabled: true,
        pushEnabled: true,
        priceDropAlerts: true,
      },
    });
    return (
      existing ?? {
        inAppEnabled: true,
        emailEnabled: true,
        pushEnabled: false,
        priceDropAlerts: true,
      }
    );
  }

  async updateNotificationPreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    const existing = await this.prisma.notificationPreference.findUnique({
      where: { userId },
      select: { fcmTokens: true },
    });
    const nextTokens = dto.fcmToken
      ? Array.from(
          new Set([...(existing?.fcmTokens ?? []), dto.fcmToken]),
        ).slice(-5)
      : existing?.fcmTokens;

    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        inAppEnabled: dto.inAppEnabled ?? true,
        emailEnabled: dto.emailEnabled ?? true,
        pushEnabled: dto.pushEnabled ?? false,
        priceDropAlerts: dto.priceDropAlerts ?? true,
        fcmTokens: dto.fcmToken ? [dto.fcmToken] : [],
      },
      update: {
        ...(dto.inAppEnabled !== undefined
          ? { inAppEnabled: dto.inAppEnabled }
          : {}),
        ...(dto.emailEnabled !== undefined
          ? { emailEnabled: dto.emailEnabled }
          : {}),
        ...(dto.pushEnabled !== undefined
          ? { pushEnabled: dto.pushEnabled }
          : {}),
        ...(dto.priceDropAlerts !== undefined
          ? { priceDropAlerts: dto.priceDropAlerts }
          : {}),
        ...(nextTokens !== undefined ? { fcmTokens: nextTokens } : {}),
      },
      select: {
        inAppEnabled: true,
        emailEnabled: true,
        pushEnabled: true,
        priceDropAlerts: true,
      },
    });
  }
}
