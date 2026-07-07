import { existsSync } from 'fs';
import { join } from 'path';
import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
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

// Paketlenmiş dağıtımda web build'i backend'in yanında `public/` klasöründe servis edilir.
// Geliştirmede bu klasör yoktur (web Vite :5173'te çalışır), o yüzden koşullu eklenir.
const publicDir = join(process.cwd(), 'public');
const staticModules: DynamicModule[] = existsSync(publicDir)
  ? [
      ServeStaticModule.forRoot({
        rootPath: publicDir,
        exclude: ['/api/{*path}'],
      }),
    ]
  : [];

@Module({
  imports: [
    ...staticModules,
    ConfigModule.forRoot({
      isGlobal: true,
      // .env'i cwd'den veya kurulum klasöründen (dist'in bir üstü) oku.
      envFilePath: [join(process.cwd(), '.env'), join(__dirname, '..', '.env')],
    }),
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
