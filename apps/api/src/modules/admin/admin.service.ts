import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgentVerificationStatus, UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  UpdateUserRolesDto,
  UpdateUserStatusDto,
  UpsertFeatureFlagDto,
  VerifyAgentDto,
} from './admin.dto';

function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  if (phone.length <= 4) return '****';
  return `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 20;
    const cursor = query.cursor
      ? await this.prisma.user.findUnique({
          where: { id: query.cursor },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid user cursor');
    }

    const rows = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        roles: true,
        status: true,
        createdAt: true,
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page.map((user) => ({
        ...user,
        phone: maskPhone(user.phone),
      })),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async updateUserStatus(
    actorUserId: string,
    targetUserId: string,
    dto: UpdateUserStatusDto,
  ) {
    if (actorUserId === targetUserId && dto.status === UserStatus.suspended) {
      throw new BadRequestException('You cannot suspend your own account');
    }
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, status: true },
    });
    if (!existing) throw new NotFoundException('User not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { status: dto.status },
        select: { id: true, status: true, roles: true },
      });
      await tx.auditLog.create({
        data: {
          actorUserId,
          action:
            dto.status === UserStatus.suspended
              ? 'admin.user.suspended'
              : 'admin.user.activated',
          entityType: 'user',
          entityId: targetUserId,
          metadata: {
            previousStatus: existing.status,
            status: dto.status,
            reason: dto.reason ?? null,
          },
        },
      });
      return updated;
    });
  }

  async updateUserRoles(
    actorUserId: string,
    targetUserId: string,
    dto: UpdateUserRolesDto,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, roles: true },
    });
    if (!existing) throw new NotFoundException('User not found');

    const uniqueRoles = Array.from(new Set(dto.roles));
    if (actorUserId === targetUserId && !uniqueRoles.includes(UserRole.admin)) {
      throw new BadRequestException('You cannot remove your own admin role');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { roles: uniqueRoles },
        select: { id: true, roles: true, status: true },
      });
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'admin.user.roles_updated',
          entityType: 'user',
          entityId: targetUserId,
          metadata: { previousRoles: existing.roles, roles: uniqueRoles },
        },
      });
      return updated;
    });
  }

  async listPendingAgents(query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 20;
    const rows = await this.prisma.agentProfile.findMany({
      where: { verificationStatus: AgentVerificationStatus.pending },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      select: {
        id: true,
        userId: true,
        agencyName: true,
        bio: true,
        areasServed: true,
        verificationStatus: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page,
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async verifyAgent(
    actorUserId: string,
    agentProfileId: string,
    dto: VerifyAgentDto,
  ) {
    const profile = await this.prisma.agentProfile.findUnique({
      where: { id: agentProfileId },
      select: {
        id: true,
        userId: true,
        verificationStatus: true,
        user: { select: { roles: true } },
      },
    });
    if (!profile) throw new NotFoundException('Agent profile not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.agentProfile.update({
        where: { id: agentProfileId },
        data: {
          verificationStatus: dto.status,
          verifiedAt: dto.status === 'verified' ? new Date() : null,
        },
        select: {
          id: true,
          userId: true,
          agencyName: true,
          verificationStatus: true,
          verifiedAt: true,
        },
      });

      if (
        dto.status === 'verified' &&
        !profile.user.roles.includes(UserRole.agent)
      ) {
        await tx.user.update({
          where: { id: profile.userId },
          data: { roles: [...profile.user.roles, UserRole.agent] },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          action:
            dto.status === 'verified'
              ? 'admin.agent.verified'
              : 'admin.agent.rejected',
          entityType: 'agent_profile',
          entityId: agentProfileId,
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

  listCategories() {
    return this.prisma.serviceCategory.findMany({
      orderBy: { slug: 'asc' },
      select: {
        id: true,
        slug: true,
        nameEn: true,
        nameUr: true,
        active: true,
      },
    });
  }

  async createCategory(actorUserId: string, dto: CreateCategoryDto) {
    const existing = await this.prisma.serviceCategory.findUnique({
      where: { slug: dto.slug },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Category slug already exists');

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.serviceCategory.create({
        data: {
          slug: dto.slug,
          nameEn: dto.nameEn,
          nameUr: dto.nameUr,
          active: dto.active ?? true,
        },
        select: {
          id: true,
          slug: true,
          nameEn: true,
          nameUr: true,
          active: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'admin.category.created',
          entityType: 'service_category',
          entityId: created.id,
          metadata: { slug: created.slug },
        },
      });
      return created;
    });
  }

  async updateCategory(
    actorUserId: string,
    id: string,
    dto: UpdateCategoryDto,
  ) {
    const existing = await this.prisma.serviceCategory.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Category not found');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.serviceCategory.update({
        where: { id },
        data: {
          ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn } : {}),
          ...(dto.nameUr !== undefined ? { nameUr: dto.nameUr } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
        },
        select: {
          id: true,
          slug: true,
          nameEn: true,
          nameUr: true,
          active: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'admin.category.updated',
          entityType: 'service_category',
          entityId: id,
          metadata: { active: updated.active },
        },
      });
      return updated;
    });
  }

  listFeatureFlags() {
    return this.prisma.featureFlag.findMany({
      orderBy: { key: 'asc' },
      select: {
        id: true,
        key: true,
        description: true,
        enabled: true,
        updatedAt: true,
      },
    });
  }

  async upsertFeatureFlag(
    actorUserId: string,
    key: string,
    dto: UpsertFeatureFlagDto,
  ) {
    const trimmedKey = key.trim();
    if (!/^[a-z0-9_.-]{2,100}$/.test(trimmedKey)) {
      throw new BadRequestException('Invalid feature flag key');
    }

    return this.prisma.$transaction(async (tx) => {
      const flag = await tx.featureFlag.upsert({
        where: { key: trimmedKey },
        create: {
          key: trimmedKey,
          enabled: dto.enabled,
          description: dto.description ?? null,
          updatedByUserId: actorUserId,
        },
        update: {
          enabled: dto.enabled,
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          updatedByUserId: actorUserId,
        },
        select: {
          id: true,
          key: true,
          description: true,
          enabled: true,
          updatedAt: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'admin.feature_flag.updated',
          entityType: 'feature_flag',
          entityId: flag.id,
          metadata: { key: flag.key, enabled: flag.enabled },
        },
      });
      return flag;
    });
  }

  async listAuditLogs(query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 30;
    const rows = await this.prisma.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { id: true, name: true } },
      },
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page,
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async getAnalytics() {
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
    const [
      totalUsers,
      newUsersLast7d,
      activeProperties,
      pendingProperties,
      verifiedAgents,
      verifiedProviders,
      openReports,
      totalServiceRequests,
      completedBookings,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({
        where: { deletedAt: null, createdAt: { gte: sevenDaysAgo } },
      }),
      this.prisma.property.count({
        where: { status: 'active', deletedAt: null },
      }),
      this.prisma.property.count({
        where: { status: 'pending', deletedAt: null },
      }),
      this.prisma.agentProfile.count({
        where: { verificationStatus: 'verified' },
      }),
      this.prisma.providerProfile.count({
        where: { verificationStatus: 'verified' },
      }),
      this.prisma.report.count({ where: { status: 'open' } }),
      this.prisma.serviceRequest.count(),
      this.prisma.booking.count({ where: { status: 'completed' } }),
    ]);

    return {
      totalUsers,
      newUsersLast7d,
      activeProperties,
      pendingProperties,
      verifiedAgents,
      verifiedProviders,
      openReports,
      totalServiceRequests,
      completedBookings,
    };
  }
}
