import type { PrismaClient } from '@prisma/client';
import { DEFAULT_CATEGORIES } from './default-categories';

export async function seedDefaultCategories(db: Pick<PrismaClient, 'category'>): Promise<number> {
  const { count } = await db.category.createMany({
    data: DEFAULT_CATEGORIES.map((category, index) => ({ ...category, sortOrder: index })),
    skipDuplicates: true,
  });
  return count;
}
