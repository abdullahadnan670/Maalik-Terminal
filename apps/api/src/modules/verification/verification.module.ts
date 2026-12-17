import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { SavedSearchesModule } from '../saved-searches/saved-searches.module';
import { StorageModule } from '../storage/storage.module';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [PrismaModule, StorageModule, SavedSearchesModule],
  controllers: [VerificationController],
  providers: [VerificationService],
})
export class VerificationModule {}
