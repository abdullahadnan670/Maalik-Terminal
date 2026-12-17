import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import { ConversationsService } from './conversations.service';

describe('ConversationsService', () => {
  const buildPrisma = () => ({
    property: { findFirst: jest.fn() },
    conversation: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    message: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  });

  it('rejects non-participants from reading conversation messages', async () => {
    const prisma = buildPrisma();
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      propertyId: 'prop-1',
      buyerUserId: 'user-a',
      sellerUserId: 'user-b',
      blockedByUserId: null,
    });
    const service = new ConversationsService(
      prisma as unknown as PrismaService,
    );

    await expect(
      service.listMessages('user-c', 'conv-1', {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects messaging your own listing', async () => {
    const prisma = buildPrisma();
    prisma.property.findFirst.mockResolvedValue({
      id: 'prop-1',
      ownerUserId: 'user-a',
    });
    const service = new ConversationsService(
      prisma as unknown as PrismaService,
    );

    await expect(
      service.createOrStart('user-a', {
        propertyId: 'prop-1',
        message: 'Is this available?',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects sending a message in a blocked conversation', async () => {
    const prisma = buildPrisma();
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      propertyId: 'prop-1',
      buyerUserId: 'user-a',
      sellerUserId: 'user-b',
      blockedByUserId: 'user-b',
    });
    const service = new ConversationsService(
      prisma as unknown as PrismaService,
    );

    await expect(
      service.sendMessage('user-a', 'conv-1', { body: 'Hello' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows participants to mark unread messages as read', async () => {
    const prisma = buildPrisma();
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      propertyId: 'prop-1',
      buyerUserId: 'user-a',
      sellerUserId: 'user-b',
      blockedByUserId: null,
    });
    prisma.message.updateMany.mockResolvedValue({ count: 2 });
    const service = new ConversationsService(
      prisma as unknown as PrismaService,
    );

    await expect(service.markRead('user-a', 'conv-1')).resolves.toEqual({
      conversationId: 'conv-1',
      markedCount: 2,
    });
  });
});
