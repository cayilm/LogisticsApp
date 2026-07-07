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
} from '@nestjs/common';
import {
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { PaginationDto, paginated } from '../../common/dto/pagination.dto';

class CustomerQueryDto extends PaginationDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(['name', 'category', 'created'])
  sortBy?: 'name' | 'category' | 'created';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir?: 'asc' | 'desc';
}

class UpsertCustomerDto {
  @IsString()
  @IsNotEmpty({ message: 'Müşteri adı zorunludur.' })
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsLatitude({ message: 'Geçersiz enlem.' })
  latitude?: number;

  @IsOptional()
  @IsLongitude({ message: 'Geçersiz boylam.' })
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  googlePlaceId?: string;

  @IsOptional()
  @IsString()
  addressText?: string;

  @IsOptional()
  @IsString()
  mapsUrl?: string;
}

@Controller('customers')
export class CustomersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Query() query: CustomerQueryDto) {
    const where: any = {};
    if (query.q) {
      where.name = { contains: query.q, mode: 'insensitive' };
    }
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    const dir = query.sortDir ?? 'asc';
    let orderBy: Prisma.CustomerOrderByWithRelationInput;
    switch (query.sortBy) {
      case 'category':
        orderBy = { category: { name: dir } };
        break;
      case 'created':
        orderBy = { createdAt: dir };
        break;
      default:
        orderBy = { name: dir };
    }
    const [data, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: { category: true },
      }),
      this.prisma.customer.count({ where }),
    ]);
    return paginated(data, total, query.page, query.limit);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.customer.findUniqueOrThrow({
      where: { id },
      include: { category: true },
    });
  }

  /** Müşteri detay ekranındaki geçmiş siparişler listesi. */
  @Get(':id/orders')
  customerOrders(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.order.findMany({
      where: { customerId: id },
      orderBy: { orderDate: 'desc' },
      include: { items: { include: { product: true } } },
    });
  }

  @Post()
  create(@Body() dto: UpsertCustomerDto) {
    return this.prisma.customer.create({ data: dto });
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertCustomerDto,
  ) {
    return this.prisma.customer.update({ where: { id }, data: dto });
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.customer.delete({ where: { id } });
  }
}
