/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit(): Promise<void> {
    const connect = this.$connect.bind(this) as () => Promise<void>;
    await connect();
  }

  async onModuleDestroy(): Promise<void> {
    const disconnect = this.$disconnect.bind(this) as () => Promise<void>;
    await disconnect();
  }
}
