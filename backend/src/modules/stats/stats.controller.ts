import { Controller, Get, Query } from '@nestjs/common';
import { StatsService } from './stats.service';

@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('summary')
  summary(@Query('start') start?: string, @Query('end') end?: string) {
    return this.stats.summary({ start, end });
  }

  @Get('orders-timeseries')
  timeseries(
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('granularity') granularity: 'day' | 'month' = 'day',
  ) {
    return this.stats.ordersTimeseries({ start, end }, granularity);
  }

  @Get('status-distribution')
  statusDistribution(
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    return this.stats.statusDistribution({ start, end });
  }

  @Get('quality')
  quality(@Query('start') start?: string, @Query('end') end?: string) {
    return this.stats.quality({ start, end });
  }

  @Get('top-customers')
  topCustomers(
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('limit') limit = '5',
  ) {
    return this.stats.topCustomers({ start, end }, Number(limit));
  }

  @Get('courier-performance')
  courierPerformance(
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    return this.stats.courierPerformance({ start, end });
  }

  @Get('product-sales')
  productSales(@Query('start') start?: string, @Query('end') end?: string) {
    return this.stats.productSales({ start, end });
  }
}
