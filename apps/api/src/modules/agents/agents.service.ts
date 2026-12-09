import { ConflictException, Injectable } from '@nestjs/common';
import { AgentVerificationStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ApplyAgentDto } from './apply-agent.dto';

@Injectable()
export class AgentsService {
  constructor(private readonly prisma: PrismaService) {}

  getCurrentApplication(userId: string) {
    return this.prisma.agentProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        agencyName: true,
        bio: true,
        areasServed: true,
        verificationStatus: true,
        verifiedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async apply(userId: string, dto: ApplyAgentDto) {
    const existing = await this.prisma.agentProfile.findUnique({
      where: { userId },
      select: { verificationStatus: true },
    });
    if (existing?.verificationStatus === AgentVerificationStatus.verified) {
      throw new ConflictException(
        'Verified agent profiles cannot be changed through onboarding',
      );
    }

    return this.prisma.agentProfile.upsert({
      where: { userId },
      create: {
        userId,
        agencyName: dto.agencyName ?? null,
        bio: dto.bio ?? null,
        areasServed: dto.areasServed,
        verificationStatus: AgentVerificationStatus.pending,
      },
      update: {
        agencyName: dto.agencyName ?? null,
        bio: dto.bio ?? null,
        areasServed: dto.areasServed,
        verificationStatus: AgentVerificationStatus.pending,
        verifiedAt: null,
      },
      select: {
        id: true,
        agencyName: true,
        bio: true,
        areasServed: true,
        verificationStatus: true,
        verifiedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
}
