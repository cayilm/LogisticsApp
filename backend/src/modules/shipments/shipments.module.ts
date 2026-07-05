import { Module } from '@nestjs/common';
import { MapsModule } from '../maps/maps.module';
import { PdfModule } from '../pdf/pdf.module';
import { ShipmentsController } from './shipments.controller';
import { ShipmentsService } from './shipments.service';

@Module({
  imports: [MapsModule, PdfModule],
  controllers: [ShipmentsController],
  providers: [ShipmentsService],
})
export class ShipmentsModule {}
