import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { type Category, CategoryKind, Prisma } from '@prisma/client';
import { ApiError } from '../api-error';
import { isStorableText, UUID } from '../entries/entry-fields';
import { PrismaService } from '../prisma.service';
import { fieldsOf } from '../request-body';
import { isFoodAndDrinks } from './default-categories';

const MAX_NAME_LENGTH = 40;
export const inSetOrder = [{ sortOrder: 'asc' as const }, { name: 'asc' as const }];

function parseKind(raw: unknown): CategoryKind {
  if (raw !== CategoryKind.INCOME && raw !== CategoryKind.EXPENSE) {
    throw new ApiError(400, 'INVALID_CATEGORY_KIND', 'ไม่รู้จักชนิดหมวดนี้');
  }
  return raw;
}

function parseName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name) throw new ApiError(400, 'CATEGORY_NAME_REQUIRED', 'กรอกชื่อหมวด');
  if (!isStorableText(name)) throw new ApiError(400, 'INVALID_CATEGORY_NAME', 'ชื่อหมวดมีอักขระที่ใช้ไม่ได้');
  if (name.length > MAX_NAME_LENGTH) {
    throw new ApiError(400, 'CATEGORY_NAME_TOO_LONG', `ชื่อหมวดยาวได้ไม่เกิน ${MAX_NAME_LENGTH} ตัวอักษร`);
  }
  return name;
}

function parseHidden(raw: unknown): boolean {
  if (typeof raw !== 'boolean') throw new ApiError(400, 'INVALID_HIDDEN', 'ค่าซ่อนหมวดไม่ถูกต้อง');
  return raw;
}

function systemCategory(): ApiError {
  return new ApiError(400, 'SYSTEM_CATEGORY', 'หมวดอาหารและเครื่องดื่มซ่อนและลบไม่ได้');
}

const REFUSED_WRITES: Record<string, () => ApiError> = {
  P2002: () => new ApiError(409, 'CATEGORY_NAME_TAKEN', 'มีหมวดชื่อนี้แล้ว'),
  P2003: () => new ApiError(409, 'CATEGORY_HAS_ENTRIES', 'ลบไม่ได้ เพราะหมวดนี้มีรายการแล้ว ให้ซ่อนหมวดแทน'),
  P2025: categoryNotFound,
};

function categoryNotFound(): ApiError {
  return new ApiError(404, 'CATEGORY_NOT_FOUND', 'ไม่พบหมวดนี้');
}

async function unlessRefused<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    const refusal = error instanceof Prisma.PrismaClientKnownRequestError ? REFUSED_WRITES[error.code] : undefined;
    throw refusal ? refusal() : error;
  }
}

@Controller('categories')
export class CategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query('kind') kind: unknown) {
    const categories = await this.prisma.category.findMany({
      where: { kind: parseKind(kind), hidden: false },
      orderBy: inSetOrder,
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

  @Get('all')
  async all(@Query('kind') kind: unknown) {
    const categories = await this.prisma.category.findMany({ where: { kind: parseKind(kind) }, orderBy: inSetOrder });
    return { categories: await Promise.all(categories.map((category) => this.managed(category))) };
  }

  @Post()
  async add(@Body() body: unknown) {
    const fields = fieldsOf(body);
    const kind = parseKind(fields.kind);
    const name = parseName(fields.name);
    const last = await this.prisma.category.aggregate({ where: { kind }, _max: { sortOrder: true } });
    const category = await unlessRefused(
      this.prisma.category.create({ data: { kind, name, sortOrder: (last._max.sortOrder ?? -1) + 1 } }),
    );
    return { category: await this.managed(category) };
  }

  @Put('order')
  async reorder(@Body() body: unknown) {
    const fields = fieldsOf(body);
    const kind = parseKind(fields.kind);
    const existing = await this.prisma.category.findMany({ where: { kind }, select: { id: true } });
    const ids = Array.isArray(fields.ids) ? fields.ids : [];
    const listsEachOnce = ids.length === existing.length && existing.every((category) => ids.includes(category.id));
    if (!listsEachOnce) {
      throw new ApiError(400, 'INVALID_CATEGORY_ORDER', 'ลำดับหมวดไม่ครบหรือไม่ถูกต้อง โหลดหน้าใหม่แล้วลองอีกครั้ง');
    }
    await this.prisma.$transaction(
      existing.map((category) =>
        this.prisma.category.update({ where: { id: category.id }, data: { sortOrder: ids.indexOf(category.id) } }),
      ),
    );
    return this.all(kind);
  }

  @Patch(':id')
  async change(@Param('id') id: string, @Body() body: unknown) {
    const fields = fieldsOf(body);
    const category = await this.existing(id);
    const name = fields.name === undefined ? undefined : parseName(fields.name);
    const hidden = fields.hidden === undefined ? undefined : parseHidden(fields.hidden);
    if (hidden && isFoodAndDrinks(category)) throw systemCategory();
    const changed = await unlessRefused(
      this.prisma.category.update({ where: { id: category.id }, data: { name, hidden } }),
    );
    return { category: await this.managed(changed) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string) {
    const category = await this.existing(id);
    if (isFoodAndDrinks(category)) throw systemCategory();
    if (await this.hasRecurringEntries(category)) {
      throw new ApiError(409, 'CATEGORY_HAS_RECURRING_ENTRIES', 'ลบไม่ได้ เพราะหมวดนี้มีรายการประจำ ให้ซ่อนหมวดแทน');
    }
    await unlessRefused(this.prisma.category.delete({ where: { id: category.id } }));
  }

  private async existing(id: string): Promise<Category> {
    const category = UUID.test(id) ? await this.prisma.category.findUnique({ where: { id } }) : null;
    if (!category) throw categoryNotFound();
    return category;
  }

  private async hasEntries(category: Category): Promise<boolean> {
    return (await this.prisma.entry.count({ where: { categoryId: category.id }, take: 1 })) > 0;
  }

  private async hasRecurringEntries(category: Category): Promise<boolean> {
    return (await this.prisma.recurringEntry.count({ where: { categoryId: category.id }, take: 1 })) > 0;
  }

  private async managed(category: Category) {
    return {
      id: category.id,
      name: category.name,
      hidden: category.hidden,
      system: isFoodAndDrinks(category),
      hasEntries: await this.hasEntries(category),
    };
  }
}
