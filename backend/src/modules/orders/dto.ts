import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { OrderStatus } from '@prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class OrderQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsDateString()
  start?: string;

  @IsOptional()
  @IsDateString()
  end?: string;

  // Sıralama: created (varsayılan) | orderDate | customer | status
  @IsOptional()
  @IsIn(['created', 'orderDate', 'customer', 'status'])
  sortBy?: 'created' | 'orderDate' | 'customer' | 'status';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir?: 'asc' | 'desc';
}

export class OrderItemDto {
  @IsUUID()
  productId: string;

  @IsInt()
  @Min(1, { message: 'Adet en az 1 olmalıdır.' })
  quantity: number;
}

export class UpsertOrderDto {
  @IsUUID()
  customerId: string;

  @IsDateString({}, { message: 'Sipariş tarihi zorunludur.' })
  orderDate: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  vatRate?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}

export class ItemFeedbackDto {
  @IsUUID()
  itemId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  deliveredQuantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  returnedQuantity?: number;

  @IsOptional()
  @IsString()
  feedbackNote?: string;
}

export class ItemsFeedbackDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemFeedbackDto)
  items: ItemFeedbackDto[];
}
