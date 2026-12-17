import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ProviderVerificationStatus,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  ApplyProviderDto,
  ListPublicProvidersQueryDto,
  VerifyProviderDto,
} from './providers.dto';

export const PROVIDERS_REQUIRE_VERIFICATION_FLAG =
  'providers_require_verification';

@Injectable()
export class ProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  listActiveCategories() {
    return this.prisma.serviceCategory.findMany({
      where: { active: true },
      orderBy: { slug: 'asc' },
      select: { id: true, slug: true, nameEn: true, nameUr: true },
    });
  }

  private async requiresVerificationForPublic(): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findUnique({
      where: { key: PROVIDERS_REQUIRE_VERIFICATION_FLAG },
      select: { enabled: true },
    });
    return flag ? flag.enabled : true;
  }

  async listPublic(query: ListPublicProvidersQueryDto) {
    const requireVerified = await this.requiresVerificationForPublic();
    const limit = query.limit ?? 20;

    const rows = await this.prisma.providerProfile.findMany({
      where: {
        verificationStatus: requireVerified
          ? ProviderVerificationStatus.verified
          : {
              in: [
                ProviderVerificationStatus.verified,
                ProviderVerificationStatus.pending,
              ],
            },
        user: { status: UserStatus.active, deletedAt: null },
        ...(query.category ? { categories: { has: query.category } } : {}),
        ...(query.area ? { serviceAreas: { has: query.area } } : {}),
        ...(query.cursor ? { id: { gt: query.cursor } } : {}),
      },
      orderBy: [{ ratingAvg: 'desc' }, { id: 'asc' }],
      take: limit + 1,
      select: {
        id: true,
        businessName: true,
        categories: true,
        bio: true,
        serviceAreas: true,
        verificationStatus: true,
        verifiedAt: true,
        ratingAvg: true,
        ratingCount: true,
        user: { select: { name: true, avatarUrl: true } },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page,
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async getPublicById(id: string) {
    const requireVerified = await this.requiresVerificationForPublic();
    const provider = await this.prisma.providerProfile.findFirst({
      where: {
        id,
        verificationStatus: requireVerified
          ? ProviderVerificationStatus.verified
          : {
              in: [
                ProviderVerificationStatus.verified,
                ProviderVerificationStatus.pending,
              ],
            },
        user: { status: UserStatus.active, deletedAt: null },
      },
      select: {
        id: true,
        businessName: true,
        categories: true,
        bio: true,
        serviceAreas: true,
        verificationStatus: true,
        verifiedAt: true,
        ratingAvg: true,
        ratingCount: true,
        user: { select: { name: true, avatarUrl: true } },
      },
    });
    if (!provider) throw new NotFoundException('Service provider not found');
    return provider;
  }

  getMine(userId: string) {
    return this.prisma.providerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        businessName: true,
        categories: true,
        bio: true,
        serviceAreas: true,
        verificationStatus: true,
        verifiedAt: true,
        ratingAvg: true,
        ratingCount: true,
      },
    });
  }

  async apply(userId: string, dto: ApplyProviderDto) {
    const uniqueSlugs = Array.from(
      new Set(
        dto.categories.map((c) => c.trim().toLowerCase()).filter(Boolean),
      ),
    );
    const activeCategories = await this.prisma.serviceCategory.findMany({
      where: { slug: { in: uniqueSlugs }, active: true },
      select: { slug: true },
    });
    if (activeCategories.length !== uniqueSlugs.length) {
      throw new BadRequestException(
        'Select valid active service categories only',
      );
    }

    const uniqueAreas = Array.from(
      new Set(dto.serviceAreas.map((a) => a.trim()).filter(Boolean)),
    );
    if (uniqueAreas.length === 0) {
      throw new BadRequestException('Select at least one service area');
    }

    const existing = await this.prisma.providerProfile.findUnique({
      where: { userId },
      select: { id: true, verificationStatus: true },
    });

    return this.prisma.providerProfile.upsert({
      where: { userId },
      create: {
        userId,
        businessName: dto.businessName,
        categories: uniqueSlugs,
        bio: dto.bio ?? null,
        serviceAreas: uniqueAreas,
        verificationStatus: ProviderVerificationStatus.pending,
      },
      update: {
        businessName: dto.businessName,
        categories: uniqueSlugs,
        bio: dto.bio ?? null,
        serviceAreas: uniqueAreas,
        verificationStatus:
          existing?.verificationStatus === ProviderVerificationStatus.verified
            ? ProviderVerificationStatus.verified
            : ProviderVerificationStatus.pending,
      },
      select: {
        id: true,
        businessName: true,
        categories: true,
        bio: true,
        serviceAreas: true,
        verificationStatus: true,
        verifiedAt: true,
      },
    });
  }

  listPendingForModeration() {
    return this.prisma.providerProfile.findMany({
      where: { verificationStatus: ProviderVerificationStatus.pending },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 50,
      select: {
        id: true,
        userId: true,
        businessName: true,
        categories: true,
        serviceAreas: true,
        verificationStatus: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async verifyProvider(
    actorUserId: string,
    providerId: string,
    dto: VerifyProviderDto,
  ) {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { id: providerId },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        user: { select: { roles: true } },
      },
    });
    if (!profile) throw new NotFoundException('Provider profile not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.providerProfile.update({
        where: { id: providerId },
        data: {
          verificationStatus: dto.status,
          verifiedAt: dto.status === 'verified' ? new Date() : null,
        },
        select: {
          id: true,
          userId: true,
          businessName: true,
          verificationStatus: true,
          verifiedAt: true,
        },
      });

      if (
        dto.status === 'verified' &&
        !profile.user.roles.includes(UserRole.provider)
      ) {
        await tx.user.update({
          where: { id: profile.userId },
          data: { roles: [...profile.user.roles, UserRole.provider] },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          action:
            dto.status === 'verified'
              ? 'provider.verified'
              : 'provider.rejected',
          entityType: 'provider_profile',
          entityId: providerId,
          metadata: {
            previousStatus: profile.verificationStatus,
            status: dto.status,
            reason: dto.reason ?? null,
          },
        },
      });
      return updated;
    });
  }

  async getDashboard(userId: string) {
    const profile = await this.prisma.providerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        businessName: true,
        categories: true,
        serviceAreas: true,
        verificationStatus: true,
        ratingAvg: true,
        ratingCount: true,
      },
    });
    if (!profile) {
      throw new NotFoundException('Provider profile not found');
    }

    const [quotes, bookings, candidateLeads] = await Promise.all([
      this.prisma.quote.findMany({
        where: { providerProfileId: profile.id },
        orderBy: [{ createdAt: 'desc' }],
        take: 30,
        select: {
          id: true,
          pricePkr: true,
          status: true,
          createdAt: true,
          serviceRequest: {
            select: {
              id: true,
              areaName: true,
              description: true,
              createdAt: true,
              category: { select: { slug: true, nameEn: true, nameUr: true } },
            },
          },
        },
      }),
      this.prisma.booking.findMany({
        where: { quote: { providerProfileId: profile.id } },
        orderBy: [{ scheduledAt: 'desc' }],
        take: 30,
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          completedAt: true,
          quote: { select: { pricePkr: true } },
          serviceRequest: {
            select: {
              id: true,
              areaName: true,
              address: true,
              description: true,
              category: { select: { slug: true, nameEn: true, nameUr: true } },
            },
          },
        },
      }),
      profile.categories.length > 0
        ? this.prisma.serviceRequest.findMany({
            where: {
              userId: { not: userId },
              status: { in: ['open', 'quoted'] },
              category: { slug: { in: profile.categories } },
            },
            orderBy: [{ createdAt: 'desc' }],
            take: 30,
            select: {
              id: true,
              areaName: true,
              address: true,
              description: true,
              budgetPkr: true,
              preferredDate: true,
              status: true,
              createdAt: true,
              category: { select: { slug: true, nameEn: true, nameUr: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const normalizedAreas = new Set(
      profile.serviceAreas.map((a) => a.trim().toLowerCase()),
    );
    const leads =
      normalizedAreas.size === 0
        ? candidateLeads
        : candidateLeads.filter((lead) =>
            normalizedAreas.has(lead.areaName.trim().toLowerCase()),
          );

    const responseMinutes = quotes
      .map(
        (q) =>
          (q.createdAt.getTime() - q.serviceRequest.createdAt.getTime()) /
          60_000,
      )
      .filter((m) => m >= 0);
    const avgResponseMinutes =
      responseMinutes.length > 0
        ? Math.round(
            responseMinutes.reduce((sum, val) => sum + val, 0) /
              responseMinutes.length,
          )
        : null;

    return {
      profile,
      stats: {
        openLeadsCount: leads.length,
        quotesSentCount: quotes.length,
        activeBookingsCount: bookings.filter(
          (b) => b.status === 'scheduled' || b.status === 'in_progress',
        ).length,
        completedBookingsCount: bookings.filter((b) => b.status === 'completed')
          .length,
        avgResponseMinutes,
        ratingAvg: profile.ratingAvg,
        ratingCount: profile.ratingCount,
      },
      leads,
      quotes,
      bookings,
    };
  }
}
