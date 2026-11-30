import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { Prisma, PrismaClient } from '@prisma/client';
import { AppConfig } from '../config';
import { createMember } from '../members/create-member';

// The server-side command that creates a member account (ADR 0006).
//   Local:  pnpm --filter api member:create
//   Docker: docker compose exec api node dist/cli/create-member.js
// It asks for everything interactively, so the password never lands in shell history.

try {
  process.loadEnvFile();
} catch {
  // no .env file: real environment variables only
}

// One readline for every question. Lines are read through its async iterator,
// which keeps lines that arrive before their question (piped input) instead of
// dropping them. Readline's echo goes through a switch that can mute the typing.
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

/** Ask a question; with `hidden`, what the person types is not echoed. */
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
