import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { validateEnvironment } from './config/environment';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './database/prisma.module';
import { DiagnosticsController } from './observability/diagnostics.controller';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { AgentsModule } from './modules/agents/agents.module';
import { PropertiesModule } from './modules/properties/properties.module';
import { AreasModule } from './modules/areas/areas.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { SavedSearchesModule } from './modules/saved-searches/saved-searches.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { ReportsModule } from './modules/reports/reports.module';
import { AdminModule } from './modules/admin/admin.module';
import { VerificationModule } from './modules/verification/verification.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { ServiceRequestsModule } from './modules/service-requests/service-requests.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { InsightsModule } from './modules/insights/insights.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
      envFilePath: ['.env', '../../.env'],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: createRedisConnection(
          config.getOrThrow<string>('REDIS_URL'),
        ),
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: (config.get<number>('THROTTLE_TTL_SECONDS') ?? 60) * 1000,
          limit: config.get<number>('THROTTLE_LIMIT') ?? 100,
        },
      ],
    }),
    SentryModule.forRoot(),
    PrismaModule,
    AuthModule,
    UsersModule,
    AgentsModule,
    PropertiesModule,
    AreasModule,
    ModerationModule,
    FavoritesModule,
    SavedSearchesModule,
    ConversationsModule,
    ReportsModule,
    AdminModule,
    VerificationModule,
    ProvidersModule,
    ServiceRequestsModule,
    BookingsModule,
    InsightsModule,
  ],
  controllers: [AppController, HealthController, DiagnosticsController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
  ],
})
export class AppModule {}

function createRedisConnection(redisUrl: string) {
  const parsedUrl = new URL(redisUrl);
  if (parsedUrl.protocol !== 'redis:' && parsedUrl.protocol !== 'rediss:') {
    throw new Error('REDIS_URL must use the redis or rediss protocol');
  }
  const database = parsedUrl.pathname.slice(1);
  const db = database ? Number(database) : undefined;
  if (db !== undefined && (!Number.isInteger(db) || db < 0)) {
    throw new Error('REDIS_URL must use a non-negative database number');
  }

  return {
    host: parsedUrl.hostname,
    port: Number(parsedUrl.port || 6379),
    ...(parsedUrl.username
      ? { username: decodeURIComponent(parsedUrl.username) }
      : {}),
    ...(parsedUrl.password
      ? { password: decodeURIComponent(parsedUrl.password) }
      : {}),
    ...(db !== undefined ? { db } : {}),
    ...(parsedUrl.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}
