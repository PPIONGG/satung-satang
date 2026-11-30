import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { Prisma, PrismaClient } from '@prisma/client';
import { AppConfig } from '../config';
import { loadOptionalEnvFile } from '../env-file';
import { createMember } from '../members/create-member';

loadOptionalEnvFile();

// External: readline's async iterator keeps piped lines that arrive early; rl.question drops them.
let muted = false;
const rl = createInterface({
  input: process.stdin,
  output: new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  }),
  terminal: process.stdin.isTTY,
});
const lines = rl[Symbol.asyncIterator]();

async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  muted = hidden;
  const line = await lines.next();
  muted = false;
  if (hidden) process.stdout.write('\n');
  if (line.done) throw new Error('ข้อมูลไม่ครบ ยกเลิกการสร้างบัญชี');
  return line.value;
}

async function main() {
  const db = new PrismaClient({ datasourceUrl: AppConfig.fromEnv().databaseUrl });
  try {
    const username = await ask('ชื่อผู้ใช้ (ใช้ตอนเข้าระบบ): ');
    const displayName = await ask('ชื่อที่แสดงในแอป: ');
    const password = await ask('รหัสผ่าน: ', true);
    if ((await ask('ยืนยันรหัสผ่าน: ', true)) !== password) {
      throw new Error('รหัสผ่านสองครั้งไม่ตรงกัน');
    }
    const member = await createMember(db, { username, displayName, password });
    console.log(`สร้างบัญชี "${member.username}" (${member.displayName}) แล้ว`);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      console.error('มีชื่อผู้ใช้นี้แล้ว');
    } else {
      console.error(error instanceof Error ? error.message : error);
    }
    process.exitCode = 1;
  } finally {
    rl.close();
    await db.$disconnect();
  }
}

void main();
