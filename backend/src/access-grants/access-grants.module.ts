import { StorageModule } from '../storage/storage.module';
import { Module } from '@nestjs/common';
import { AccessGrantsController } from './access-grants.controller';
import { AccessGrantsService } from './access-grants.service';

@Module({
  imports: [StorageModule],
  controllers: [AccessGrantsController],
  providers: [AccessGrantsService],
})
export class AccessGrantsModule {}
