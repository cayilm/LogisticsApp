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
} from '@nestjs/common';
import { Response } from 'express';
import {
  DeliverShipmentDto,
  ShipmentQueryDto,
  UpsertShipmentDto,
} from './dto';
import { ShipmentsService } from './shipments.service';

@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly shipments: ShipmentsService) {}

  @Get()
  findAll(@Query() query: ShipmentQueryDto) {
    return this.shipments.findAll(query);
  }

  @Get('available-orders')
  availableOrders(@Query('start') start: string, @Query('end') end: string) {
    return this.shipments.availableOrders(start, end);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.shipments.findOne(id);
  }

  @Post()
  create(@Body() dto: UpsertShipmentDto) {
    return this.shipments.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertShipmentDto,
  ) {
    return this.shipments.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.shipments.remove(id);
  }

  @Post(':id/route')
  buildRoute(@Param('id', ParseUUIDPipe) id: string) {
    return this.shipments.buildRoute(id);
  }

  @Post(':id/report')
  report(@Param('id', ParseUUIDPipe) id: string) {
    return this.shipments.createReport(id);
  }

  @Post(':id/unreport')
  unreport(@Param('id', ParseUUIDPipe) id: string) {
    return this.shipments.unreport(id);
  }

  @Post(':id/start')
  start(@Param('id', ParseUUIDPipe) id: string) {
    return this.shipments.start(id);
  }

  @Post(':id/deliver')
  deliver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeliverShipmentDto,
  ) {
    return this.shipments.deliver(id, dto);
  }

  @Get(':id/export.pdf')
  async exportPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const buffer = await this.shipments.exportPdf(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="sevkiyat-${id}.pdf"`,
    });
    res.send(buffer);
  }
}
