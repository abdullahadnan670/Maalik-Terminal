import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../../database/prisma.module';
import { PropertiesModule } from '../properties/properties.module';
import { SAVED_SEARCH_DIGEST_QUEUE } from './saved-searches.constants';
import { SavedSearchDigestProcessor } from './saved-search-digest.processor';
import { SavedSearchesController } from './saved-searches.controller';
import { SavedSearchesService } from './saved-searches.service';
import { SmtpMailerService } from './smtp-mailer.service';

@Module({
  imports: [
    PrismaModule,
    PropertiesModule,
    BullModule.registerQueue({ name: SAVED_SEARCH_DIGEST_QUEUE }),
  ],
  controllers: [SavedSearchesController],
  providers: [
    SavedSearchesService,
    SavedSearchDigestProcessor,
    SmtpMailerService,
  ],
  exports: [SmtpMailerService],
})
export class SavedSearchesModule {}
