import { PrismaClient } from '@prisma/client';

export const TEST_DATABASE_LOCK_KEY = 5434_2026;

function onOneConnection(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set('connection_limit', '1');
  url.searchParams.set('max_idle_connection_lifetime', '0');
  return url.toString();
}

export async function holdTestDatabase(databaseUrl: string, announceWaiting: (message: string) => void): Promise<() => Promise<void>> {
  const holder = new PrismaClient({ datasourceUrl: onOneConnection(databaseUrl) });
  const [{ taken }] = await holder.$queryRaw<{ taken: boolean }[]>`SELECT pg_try_advisory_lock(${TEST_DATABASE_LOCK_KEY}) AS taken`;
  if (!taken) {
    announceWaiting('ฐานข้อมูลเทสต์ถูกใช้อยู่โดยอีกรัน รอให้รันนั้นจบก่อน (ตั้ง TEST_DATABASE_URL เป็นฐานอื่นเพื่อรันพร้อมกัน ดู README หัวข้อทำงานหลาย worktree พร้อมกัน)');
    await holder.$executeRaw`SELECT pg_advisory_lock(${TEST_DATABASE_LOCK_KEY})`;
  }
  return () => holder.$disconnect();
}
