import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { systemClock } from '../clock';
import { AppConfig } from '../config';
import { loadOptionalEnvFile } from '../env-file';
import { type PlannedEntry, recordPlannedEntries } from '../entries/record-entries-from-file';

loadOptionalEnvFile();

function baht(satang: number): string {
  return (satang / 100).toLocaleString('th-TH', { minimumFractionDigits: 2 });
}

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) throw new Error('ใช้: node dist/cli/record-entries.js <ไฟล์ JSON> [--apply]');
  const apply = flags.includes('--apply');
  const planned = (JSON.parse(readFileSync(file, 'utf8')) as { entries: PlannedEntry[] }).entries;

  const db = new PrismaClient({ datasourceUrl: AppConfig.fromEnv().databaseUrl });
  try {
    const recorded = await recordPlannedEntries(db, planned, { apply, now: systemClock.now() });
    const totals = new Map<string, number>();
    for (const entry of recorded) {
      console.log(`${entry.date} ${entry.type.padEnd(14)} ${baht(entry.totalSatang).padStart(12)}  ${entry.title}`);
      const parts = entry.type === 'EXPENSE' ? entry.shares.map((share) => [share.member.displayName, share.amountSatang] as const) : [[entry.owner?.displayName ?? '', entry.totalSatang] as const];
      for (const [name, satang] of parts) totals.set(`${entry.type} ${name}`, (totals.get(`${entry.type} ${name}`) ?? 0) + satang);
    }
    for (const [key, satang] of totals) console.log(`รวม ${key}: ${baht(satang)}`);
    console.log(apply ? `บันทึกแล้ว ${recorded.length} รายการ` : `ตรวจผ่าน ${recorded.length} รายการ ยังไม่ได้บันทึก ใส่ --apply เพื่อบันทึกจริง`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
