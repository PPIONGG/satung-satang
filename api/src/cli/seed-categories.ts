import { PrismaClient } from '@prisma/client';
import { seedDefaultCategories } from '../categories/seed-default-categories';
import { AppConfig } from '../config';
import { loadOptionalEnvFile } from '../env-file';

loadOptionalEnvFile();

async function main() {
  const db = new PrismaClient({ datasourceUrl: AppConfig.fromEnv().databaseUrl });
  try {
    const created = await seedDefaultCategories(db);
    console.log(created === 0 ? 'มีหมวดตั้งต้นครบแล้ว ไม่ได้สร้างเพิ่ม' : `สร้างหมวดตั้งต้น ${created} หมวดแล้ว`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

void main();
