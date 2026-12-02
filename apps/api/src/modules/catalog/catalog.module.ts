import { Module } from '@nestjs/common';
import { ItemsController, ItemsService } from './items.js';
import { CatalogService, CategoriesController, ProductsController, VariantsController } from './products.js';

@Module({
  controllers: [CategoriesController, ProductsController, VariantsController, ItemsController],
  providers: [CatalogService, ItemsService],
})
export class CatalogModule {}
