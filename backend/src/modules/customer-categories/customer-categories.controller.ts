import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { PrismaService } from '../../common/prisma.service';

class UpsertCategoryDto {
  @IsString()
  @IsNotEmpty({ message: 'Kategori adı zorunludur.' })
  @MaxLength(120)
  name: string;
}

@Controller('customer-categories')
export class CustomerCategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  findAll() {
    return this.prisma.customerCategory.findMany({ orderBy: { name: 'asc' } });
  }

  @Post()
  create(@Body() dto: UpsertCategoryDto) {
    return this.prisma.customerCategory.create({ data: dto });
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertCategoryDto,
  ) {
    return this.prisma.customerCategory.update({ where: { id }, data: dto });
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.customerCategory.delete({ where: { id } });
  }
}
