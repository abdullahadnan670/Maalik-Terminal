import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../../database/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { PropertiesController } from './properties.controller';
import { PropertyMediaController } from './property-media.controller';
import { PropertyMediaProcessor } from './property-media.processor';
import { PropertyMediaService } from './property-media.service';
import { PROPERTY_MEDIA_QUEUE } from './property-media.constants';
import { PropertiesService } from './properties.service';
import { ListingFraudService } from './listing-fraud.service';
import { PublicPropertiesController } from './public-properties.controller';
import { PublicPropertiesService } from './public-properties.service';

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    BullModule.registerQueue({ name: PROPERTY_MEDIA_QUEUE }),
  ],
  controllers: [
    PropertiesController,
    PropertyMediaController,
    PublicPropertiesController,
  ],
  providers: [
    PropertiesService,
    ListingFraudService,
    PropertyMediaService,
    PropertyMediaProcessor,
    PublicPropertiesService,
  ],
  exports: [PublicPropertiesService],
})
export class PropertiesModule {}
