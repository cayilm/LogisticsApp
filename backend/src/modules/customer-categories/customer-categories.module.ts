import { Module } from '@nestjs/common';
import { CustomerCategoriesController } from './customer-categories.controller';

@Module({
  controllers: [CustomerCategoriesController],
})
export class CustomerCategoriesModule {}
