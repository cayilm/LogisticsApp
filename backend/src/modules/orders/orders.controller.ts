import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileInterceptor,
  FilesInterceptor,
} from '@nestjs/platform-express';
import { Response } from 'express';
import { ItemsFeedbackDto, OrderQueryDto, UpsertOrderDto } from './dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  findAll(@Query() query: OrderQueryDto) {
    return this.orders.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.findOne(id);
  }

  @Post()
  create(@Body() dto: UpsertOrderDto) {
    return this.orders.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertOrderDto) {
    return this.orders.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.remove(id);
  }

  @Post(':id/delivery-notes')
  @UseInterceptors(FilesInterceptor('files', 10))
  addDeliveryNotes(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.orders.addDeliveryNotes(id, files ?? []);
  }

  @Delete(':id/delivery-notes/:fileId')
  removeDeliveryNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.orders.removeDeliveryNote(id, fileId);
  }

  @Post(':id/invoice')
  @UseInterceptors(FileInterceptor('file'))
  setInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.orders.setInvoice(id, file);
  }

  @Get(':id/invoice')
  getInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getInvoiceUrl(id);
  }

  @Patch(':id/items-feedback')
  updateFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ItemsFeedbackDto,
  ) {
    return this.orders.updateItemsFeedback(id, dto);
  }

  @Get(':id/document.pdf')
  async document(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const buffer = await this.orders.generateDocumentPdf(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="siparis-${id}.pdf"`,
    });
    res.send(buffer);
  }
}
