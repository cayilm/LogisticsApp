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
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PrismaService } from '../../common/prisma.service';
import { PaginationDto, paginated } from '../../common/dto/pagination.dto';

class UpsertCourierDto {
  @IsString()
  @IsNotEmpty({ message: 'Ad Soyad zorunludur.' })
  @MaxLength(200)
  fullName: string;

  @IsString()
  @IsNotEmpty({ message: 'Telefon zorunludur.' })
  @MaxLength(30)
  phone: string;

  @IsOptional()
  @IsEmail({}, { message: 'Geçerli bir email giriniz.' })
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  vehiclePlate?: string;
}

@Controller('couriers')
export class CouriersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Query() query: PaginationDto) {
    const where = query.q
      ? {
          OR: [
            { fullName: { contains: query.q, mode: 'insensitive' as const } },
            { phone: { contains: query.q, mode: 'insensitive' as const } },
            {
              vehiclePlate: {
                contains: query.q,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {};
    const [data, total] = await Promise.all([
      this.prisma.courier.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { fullName: 'asc' },
      }),
      this.prisma.courier.count({ where }),
    ]);
    return paginated(data, total, query.page, query.limit);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.courier.findUniqueOrThrow({ where: { id } });
  }

  @Post()
  create(@Body() dto: UpsertCourierDto) {
    return this.prisma.courier.create({ data: dto });
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertCourierDto) {
    return this.prisma.courier.update({ where: { id }, data: dto });
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.courier.delete({ where: { id } });
  }
}
