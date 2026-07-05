import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './common/prisma.module';
import { StatsModule } from './modules/stats/stats.module';
import { ProductsModule } from './modules/products/products.module';
import { CustomerCategoriesModule } from './modules/customer-categories/customer-categories.module';
import { CustomersModule } from './modules/customers/customers.module';
import { CouriersModule } from './modules/couriers/couriers.module';
import { OrdersModule } from './modules/orders/orders.module';
import { ShipmentsModule } from './modules/shipments/shipments.module';
import { FilesModule } from './modules/files/files.module';
import { MapsModule } from './modules/maps/maps.module';
import { PdfModule } from './modules/pdf/pdf.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    FilesModule,
    PdfModule,
    MapsModule,
    StatsModule,
    ProductsModule,
    CustomerCategoriesModule,
    CustomersModule,
    CouriersModule,
    OrdersModule,
    ShipmentsModule,
  ],
})
export class AppModule {}
