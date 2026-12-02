import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = 'ใช้: node scripts/try-without.mjs <ไฟล์> <ข้อความที่จะเปลี่ยน> <ข้อความแทน> -- <คำสั่งรันเทสต์...>';

export function backupOf(file) {
  return `${file}.try-without-backup`;
}

function occurrencesOf(text, find) {
  return find === '' ? 0 : text.split(find).length - 1;
}

function refused(message) {
  return { outcome: 'refused', message };
}

function putBack(file) {
  const backup = backupOf(file);
  if (!existsSync(backup)) return;
  writeFileSync(file, readFileSync(backup, 'utf8'));
  rmSync(backup);
}

function brokenRun(result) {
  if (result.error) return `รันคำสั่งเทสต์ไม่ได้: ${result.error.message}`;
  if (result.signal) return `คำสั่งเทสต์ถูกหยุดด้วย ${result.signal}`;
  return null;
}

export function tryWithout({ file, find, replace, run }) {
  putBack(file);
  const original = readFileSync(file, 'utf8');
  if (replace === find) return refused('ข้อความแทนเหมือนข้อความเดิม ไม่มีอะไรเปลี่ยน');
  const found = occurrencesOf(original, find);
  if (found !== 1) return refused(`เจอข้อความที่จะเปลี่ยน ${found} ครั้งใน ${file} ต้องเจอครั้งเดียวพอดี`);

  const before = run();
  const beforeBroken = brokenRun(before);
  if (beforeBroken) return refused(beforeBroken);
  if (before.status !== 0) return refused('เทสต์ล้มอยู่แล้วก่อนเปลี่ยนอะไร จึงบอกไม่ได้ว่ามีเทสต์คุมเงื่อนไขนี้');

  writeFileSync(backupOf(file), original);
  writeFileSync(file, original.replace(find, () => replace));
  try {
    const after = run();
    const afterBroken = brokenRun(after);
    if (afterBroken) return refused(afterBroken);
    return after.status === 0
      ? { outcome: 'unguarded', message: 'เทสต์ยังผ่านเมื่อเปลี่ยนเงื่อนไขนี้ ยังไม่มีเทสต์คุมเงื่อนไขนี้' }
      : { outcome: 'guarded', message: 'เทสต์ล้มเมื่อเปลี่ยนเงื่อนไขนี้ มีเทสต์คุมแล้ว' };
  } finally {
    putBack(file);
  }
}

const EXIT_CODE_OF = { guarded: 0, unguarded: 1, refused: 2 };

function main(argv) {
  const separator = argv.indexOf('--');
  const [file, find, replace] = argv.slice(0, separator);
  const command = argv.slice(separator + 1);
  if (separator !== 3 || command.length === 0) {
    console.error(USAGE);
    return 2;
  }
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      putBack(file);
      process.exit(2);
    });
  }
  const result = tryWithout({
    file,
    find,
    replace,
    run: () => spawnSync(command[0], command.slice(1), { stdio: 'inherit' }),
  });
  console.log(`\n${result.message} (ไฟล์ ${file} เหมือนก่อนรันแล้ว)`);
  return EXIT_CODE_OF[result.outcome];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
