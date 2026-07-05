import {
  BadRequestException,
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
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { PaginationDto, paginated } from '../../common/dto/pagination.dto';

class ProductInfoItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Etiket adı boş olamaz.' })
  @MaxLength(120)
  label: string;

  @IsString()
  value: string;
}

class UpsertProductDto {
  @IsString()
  @IsNotEmpty({ message: 'Ürün adı zorunludur.' })
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  ingredients?: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Fiyat geçersiz.' })
  @Min(0, { message: 'Fiyat negatif olamaz.' })
  price: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductInfoItemDto)
  info?: ProductInfoItemDto[];
}

@Controller('products')
export class ProductsController {
  constructor(private readonly prisma: PrismaService) {}

  /** "Ürün Bilgisi" etiketlerinin benzersiz olduğunu doğrular; sıra korunur. */
  private validateInfo(info?: ProductInfoItemDto[]): Prisma.InputJsonValue {
    if (!info || info.length === 0) return [];
    const labels = info.map((i) => i.label.trim().toLocaleLowerCase('tr'));
    const unique = new Set(labels);
    if (unique.size !== labels.length) {
      throw new BadRequestException(
        'Aynı etiket birden fazla kez girilemez.',
      );
    }
    return info as unknown as Prisma.InputJsonValue;
  }

  @Get()
  async findAll(@Query() query: PaginationDto) {
    const where = query.q
      ? { name: { contains: query.q, mode: 'insensitive' as const } }
      : {};
    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { name: 'asc' },
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginated(data, total, query.page, query.limit);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.product.findUniqueOrThrow({ where: { id } });
  }

  @Post()
  create(@Body() dto: UpsertProductDto) {
    return this.prisma.product.create({
      data: {
        name: dto.name,
        ingredients: dto.ingredients,
        price: dto.price,
        info: this.validateInfo(dto.info),
      },
    });
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertProductDto) {
    return this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        ingredients: dto.ingredients,
        price: dto.price,
        info: this.validateInfo(dto.info),
      },
    });
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.product.delete({ where: { id } });
  }
}
