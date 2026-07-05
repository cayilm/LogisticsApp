import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { ShipmentStatus } from '@prisma/client';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class ShipmentQueryDto extends PaginationDto {
  @IsOptional()
  @IsEnum(ShipmentStatus)
  status?: ShipmentStatus;

  @IsOptional()
  @IsUUID()
  courierId?: string;
}

export class ShipmentOrderRefDto {
  @IsUUID()
  orderId: string;

  @IsInt()
  @Min(1)
  sequence: number;
}

export class UpsertShipmentDto {
  @IsUUID()
  courierId: string;

  @IsDateString()
  shipmentDate: string;

  @IsDateString()
  dateRangeStart: string;

  @IsDateString()
  dateRangeEnd: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShipmentOrderRefDto)
  orders: ShipmentOrderRefDto[];
}

export class DeliverItemFeedbackDto {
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

export class DeliverShipmentDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliverItemFeedbackDto)
  feedback?: DeliverItemFeedbackDto[];
}
