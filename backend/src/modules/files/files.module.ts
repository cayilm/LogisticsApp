import { Module } from '@nestjs/common';
import { FilesService } from './files.service';
import { StorageService } from './storage.service';

@Module({
  providers: [FilesService, StorageService],
  exports: [FilesService, StorageService],
})
export class FilesModule {}
