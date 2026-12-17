import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PropertyStatus, ProviderVerificationStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ListPropertiesQueryDto } from '../properties/list-properties-query.dto';
import { CreateConversationDto } from './create-conversation.dto';
import { SendMessageDto } from './send-message.dto';

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireParticipant(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        propertyId: true,
        buyerUserId: true,
        sellerUserId: true,
        blockedByUserId: true,
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    if (
      conversation.buyerUserId !== userId &&
      conversation.sellerUserId !== userId
    ) {
      throw new ForbiddenException('Only conversation participants can access');
    }
    return conversation;
  }

  async createOrStart(userId: string, dto: CreateConversationDto) {
    if (!dto.propertyId && !dto.serviceRequestId) {
      throw new BadRequestException(
        'Either propertyId or serviceRequestId is required',
      );
    }
    if (dto.serviceRequestId) {
      return this.createOrStartForServiceRequest(
        userId,
        dto.serviceRequestId,
        dto.message,
        dto.providerUserId,
      );
    }

    const property = await this.prisma.property.findFirst({
      where: {
        id: dto.propertyId,
        status: PropertyStatus.active,
        deletedAt: null,
      },
      select: { id: true, ownerUserId: true },
    });
    if (!property) {
      throw new NotFoundException('Published property not found');
    }
    if (property.ownerUserId === userId) {
      throw new BadRequestException('You cannot message your own listing');
    }

    const existing = await this.prisma.conversation.findUnique({
      where: {
        propertyId_buyerUserId: {
          propertyId: property.id,
          buyerUserId: userId,
        },
      },
      select: { id: true, blockedByUserId: true },
    });

    if (existing?.blockedByUserId) {
      throw new ForbiddenException('This conversation is blocked');
    }

    const now = new Date();
    if (existing) {
      const message = await this.prisma.$transaction(async (tx) => {
        const created = await tx.message.create({
          data: {
            conversationId: existing.id,
            senderUserId: userId,
            body: dto.message,
          },
          select: {
            id: true,
            conversationId: true,
            senderUserId: true,
            body: true,
            readAt: true,
            createdAt: true,
          },
        });
        await tx.conversation.update({
          where: { id: existing.id },
          data: { lastMessageAt: now },
        });
        return created;
      });
      return { conversationId: existing.id, message };
    }

    const created = await this.prisma.conversation.create({
      data: {
        propertyId: property.id,
        buyerUserId: userId,
        sellerUserId: property.ownerUserId,
        lastMessageAt: now,
        messages: {
          create: {
            senderUserId: userId,
            body: dto.message,
          },
        },
      },
      select: {
        id: true,
        messages: {
          take: 1,
          select: {
            id: true,
            conversationId: true,
            senderUserId: true,
            body: true,
            readAt: true,
            createdAt: true,
          },
        },
      },
    });

    return { conversationId: created.id, message: created.messages[0] };
  }

  private async createOrStartForServiceRequest(
    userId: string,
    serviceRequestId: string,
    messageBody: string,
    providerUserId?: string,
  ) {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: serviceRequestId },
      select: {
        id: true,
        userId: true,
        category: { select: { slug: true } },
      },
    });
    if (!request) {
      throw new NotFoundException('Service request not found');
    }

    let buyerUserId: string;
    let sellerUserId: string;
    if (request.userId === userId) {
      if (!providerUserId || providerUserId === userId) {
        throw new BadRequestException(
          'Specify the providerUserId to message for this service request',
        );
      }
      buyerUserId = userId;
      sellerUserId = providerUserId;
    } else {
      const provider = await this.prisma.providerProfile.findUnique({
        where: { userId },
        select: { verificationStatus: true, categories: true },
      });
      if (
        !provider ||
        provider.verificationStatus !== ProviderVerificationStatus.verified ||
        !provider.categories.includes(request.category.slug)
      ) {
        throw new ForbiddenException(
          'Only matching verified providers can message about this service request',
        );
      }
      buyerUserId = request.userId;
      sellerUserId = userId;
    }

    const existing = await this.prisma.conversation.findUnique({
      where: {
        serviceRequestId_sellerUserId: {
          serviceRequestId: request.id,
          sellerUserId,
        },
      },
      select: { id: true, blockedByUserId: true },
    });
    if (existing?.blockedByUserId) {
      throw new ForbiddenException('This conversation is blocked');
    }

    const now = new Date();
    if (existing) {
      const message = await this.prisma.$transaction(async (tx) => {
        const created = await tx.message.create({
          data: {
            conversationId: existing.id,
            senderUserId: userId,
            body: messageBody,
          },
          select: {
            id: true,
            conversationId: true,
            senderUserId: true,
            body: true,
            readAt: true,
            createdAt: true,
          },
        });
        await tx.conversation.update({
          where: { id: existing.id },
          data: { lastMessageAt: now },
        });
        return created;
      });
      return { conversationId: existing.id, message };
    }

    const created = await this.prisma.conversation.create({
      data: {
        serviceRequestId: request.id,
        buyerUserId,
        sellerUserId,
        lastMessageAt: now,
        messages: {
          create: { senderUserId: userId, body: messageBody },
        },
      },
      select: {
        id: true,
        messages: {
          take: 1,
          select: {
            id: true,
            conversationId: true,
            senderUserId: true,
            body: true,
            readAt: true,
            createdAt: true,
          },
        },
      },
    });
    return { conversationId: created.id, message: created.messages[0] };
  }

  async listForUser(userId: string, query: ListPropertiesQueryDto) {
    const limit = query.limit ?? 20;
    const cursor = query.cursor
      ? await this.prisma.conversation.findFirst({
          where: {
            id: query.cursor,
            OR: [{ buyerUserId: userId }, { sellerUserId: userId }],
          },
          select: { id: true, lastMessageAt: true },
        })
      : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid conversation cursor');
    }

    const rows = await this.prisma.conversation.findMany({
      where: {
        AND: [
          { OR: [{ buyerUserId: userId }, { sellerUserId: userId }] },
          ...(cursor
            ? [
                {
                  OR: [
                    { lastMessageAt: { lt: cursor.lastMessageAt } },
                    {
                      lastMessageAt: cursor.lastMessageAt,
                      id: { lt: cursor.id },
                    },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        propertyId: true,
        buyerUserId: true,
        sellerUserId: true,
        blockedByUserId: true,
        lastMessageAt: true,
        property: { select: { id: true, title: true } },
        buyer: { select: { id: true, name: true } },
        seller: { select: { id: true, name: true } },
        messages: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { id: true, body: true, senderUserId: true, createdAt: true },
        },
        _count: {
          select: {
            messages: {
              where: {
                senderUserId: { not: userId },
                readAt: null,
              },
            },
          },
        },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page.map((row) => ({
        id: row.id,
        property: row.property,
        counterparty: row.buyerUserId === userId ? row.seller : row.buyer,
        blockedByUserId: row.blockedByUserId,
        lastMessage: row.messages[0] ?? null,
        lastMessageAt: row.lastMessageAt,
        unreadCount: row._count.messages,
      })),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async listMessages(
    userId: string,
    conversationId: string,
    query: ListPropertiesQueryDto,
  ) {
    await this.requireParticipant(userId, conversationId);
    const limit = query.limit ?? 30;
    const cursor = query.cursor
      ? await this.prisma.message.findFirst({
          where: { id: query.cursor, conversationId },
          select: { id: true, createdAt: true },
        })
      : null;
    if (query.cursor && !cursor) {
      throw new BadRequestException('Invalid message cursor');
    }

    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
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
        conversationId: true,
        senderUserId: true,
        body: true,
        readAt: true,
        createdAt: true,
        sender: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      currentUserId: userId,
      items: page.reverse(),
      nextCursor: hasMore ? (page[0]?.id ?? null) : null,
    };
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ) {
    const conversation = await this.requireParticipant(userId, conversationId);
    if (conversation.blockedByUserId) {
      throw new ForbiddenException('This conversation is blocked');
    }

    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: {
          conversationId,
          senderUserId: userId,
          body: dto.body,
        },
        select: {
          id: true,
          conversationId: true,
          senderUserId: true,
          body: true,
          readAt: true,
          createdAt: true,
          sender: { select: { id: true, name: true, avatarUrl: true } },
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      });
      return message;
    });
  }

  async markRead(userId: string, conversationId: string) {
    await this.requireParticipant(userId, conversationId);
    const result = await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderUserId: { not: userId },
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { conversationId, markedCount: result.count };
  }

  async setBlocked(userId: string, conversationId: string, blocked: boolean) {
    const conversation = await this.requireParticipant(userId, conversationId);
    if (
      !blocked &&
      conversation.blockedByUserId &&
      conversation.blockedByUserId !== userId
    ) {
      throw new ForbiddenException(
        'Only the user who blocked this conversation can unblock it',
      );
    }

    return this.prisma.conversation.update({
      where: { id: conversationId },
      data: { blockedByUserId: blocked ? userId : null },
      select: { id: true, blockedByUserId: true },
    });
  }
}
