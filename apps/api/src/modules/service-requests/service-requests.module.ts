import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { SavedSearchesModule } from '../saved-searches/saved-searches.module';
import { StorageModule } from '../storage/storage.module';
import { ServiceRequestsController } from './service-requests.controller';
import { ServiceRequestsService } from './service-requests.service';

@Module({
  imports: [PrismaModule, StorageModule, SavedSearchesModule],
  controllers: [ServiceRequestsController],
  providers: [ServiceRequestsService],
  exports: [ServiceRequestsService],
})
export class ServiceRequestsModule {}
