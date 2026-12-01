import { Controller, Get, Query } from '@nestjs/common';
import { CategoryKind } from '@prisma/client';
import { ApiError } from '../api-error';
import { PrismaService } from '../prisma.service';
import { isFoodAndDrinks } from './default-categories';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query('kind') kind: unknown) {
    if (kind !== CategoryKind.INCOME && kind !== CategoryKind.EXPENSE) {
      throw new ApiError(400, 'INVALID_CATEGORY_KIND', 'ไม่รู้จักชนิดหมวดนี้');
    }
    const categories = await this.prisma.category.findMany({
      where: { kind, hidden: false },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, key: true },
    });
    return {
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        requiresMealKind: isFoodAndDrinks(category),
      })),
    };
  }
}
