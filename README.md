# สตุ้งสตางค์

เว็บแอปบันทึกรายรับรายจ่ายของบ้าน ออกแบบสำหรับมือถือก่อน คำศัพท์ของโปรเจกต์อยู่ใน [`GLOSSARY.md`](GLOSSARY.md) และการตัดสินใจหลักอยู่ใน [`docs/adr/`](docs/adr/)

## โครงสร้าง

| โฟลเดอร์ | คืออะไร |
| --- | --- |
| `web/` | หน้าเว็บ Next.js (React, TypeScript, Tailwind) |
| `api/` | API NestJS ต่อกับ PostgreSQL ผ่าน Prisma กติกาการเงินทั้งหมดอยู่ที่นี่ (ADR 0001) |
| `docker/` | สคริปต์ตั้งต้นของ PostgreSQL สร้างฐานข้อมูล `satung_test` สำหรับเทสต์ |

## สิ่งที่ต้องมี

- Node.js 24 และ pnpm 11 (เปิดด้วย `corepack enable`)
- Docker และ Docker Compose
- ShellCheck สำหรับ `pnpm lint` (`brew install shellcheck` บน Mac ส่วน runner ของ GitHub Actions มีให้แล้ว)

## รันโปรเจกต์

คำสั่งเดียว รันหน้าเว็บ, API และ PostgreSQL ใน Docker:

```sh
docker compose up --build
```

- หน้าเว็บ: http://localhost:3000 ต้องเข้าระบบก่อน สถานะของฐานข้อมูลอยู่ในหน้าตั้งค่า
- API: http://localhost:4000 ทุกเส้นทางต้องมี session ยกเว้น `POST /auth/login` เบราว์เซอร์เรียก API ผ่าน http://localhost:3000/api (ADR 0008)
- PostgreSQL: `127.0.0.1:5434` (ไม่ชน PostgreSQL ที่ติดตั้งในเครื่อง)

API ใช้ migration ล่าสุดกับฐานข้อมูลเองทุกครั้งที่เริ่ม

ขั้นตอนขึ้น VPS อยู่ใน [`docs/deploy.md`](docs/deploy.md) และการสำรองกับกู้คืนข้อมูลอยู่ใน [`docs/backup.md`](docs/backup.md)

### สร้างบัญชีสมาชิก

ไม่มีหน้าสมัคร บัญชีสร้างด้วยคำสั่งฝั่งเซิร์ฟเวอร์เท่านั้น (ADR 0006) คำสั่งจะถามชื่อผู้ใช้ ชื่อที่แสดง และรหัสผ่านทีละข้อ รหัสผ่านจึงไม่ค้างใน shell history:

```sh
docker compose exec api node dist/cli/create-member.js   # เมื่อรันด้วย Docker
pnpm --filter api member:create                          # เมื่อรัน API บนเครื่อง
```

session อยู่ได้ 30 วันนับจากการใช้งานครั้งล่าสุด

### สร้างหมวดตั้งต้น

หมวดรายรับและรายจ่ายตั้งต้น (รายชื่ออยู่ใน `api/src/categories/default-categories.ts`) สร้างด้วยคำสั่งฝั่งเซิร์ฟเวอร์ รันซ้ำได้ คำสั่งจะสร้างเฉพาะหมวดที่ยังไม่มี และไม่สร้างหมวดที่ถูกเปลี่ยนชื่อไปแล้วซ้ำ:

```sh
docker compose exec api node dist/cli/seed-categories.js   # เมื่อรันด้วย Docker
pnpm --filter api categories:seed                         # เมื่อรัน API บนเครื่อง
```

### รันแบบแก้โค้ดแล้วเห็นผลทันที

เปิดเฉพาะฐานข้อมูลใน Docker แล้วรัน API กับหน้าเว็บบนเครื่อง:

```sh
pnpm install
pnpm db:up
cp api/.env.example api/.env
pnpm --filter api db:migrate
pnpm --filter api dev    # http://localhost:4000
pnpm --filter web dev    # http://localhost:3000 (อีกหน้าต่าง)
```

ถ้า `docker compose up` ยังรันอยู่ ให้หยุด service `api` และ `web` ก่อน เพราะใช้ port เดียวกัน

### preview สำหรับ Claude Code

`.claude/launch.json` มี `preview-api` (port 4100) กับ `preview-web` (port 3100) ที่ใช้ฐานข้อมูล `satung_preview` แยกจาก `satung` ในฐานนี้มีสมาชิกสมมุติ `member1` กับ `member2` รหัสผ่านเดียวกับใน `e2e/support/fictional-members.json`

- `pnpm preview:seed` ล้างรายการและงบในฐาน `satung_preview` แล้วเตรียมข้อมูลสมมุติของรอบก่อนกับรอบนี้ให้เห็นหน้างบครบสถานะ: วันที่ประหยัด วันที่กินเกิน วันที่ไม่ได้จด จำนวนที่มีเศษสตางค์ วันนี้ที่ยังเหลือ (สมาชิก 1) และวันนี้ที่กินเกิน (สมาชิก 2) ต้องเปิด `preview-api` ก่อน และจะไม่ทำงานกับฐานที่ชื่อไม่ลงท้าย `_preview` รันแล้วต้องเข้าระบบใหม่
- `preview-api` เปิดฐานข้อมูลใน Docker (`pnpm db:up`) แล้วรัน `db:migrate` กับ `satung_preview` ก่อนเปิดทุกครั้ง ถ้า port 4100 ไม่ว่างจะล้มแทนการย้ายไป port อื่น เพราะ `preview-web` เรียก API ที่ 4100 ตายตัว หลังดึงหรือสร้าง commit ที่มี migration ขณะเซิร์ฟเวอร์เปิดอยู่ ให้หยุดแล้วเปิด `preview-api` ใหม่
- ถ้าหน้าใดตอบ 500 ด้วย "Element type is invalid" ทั้งที่ typecheck ผ่าน แปลว่า dev server ค้าง cache เก่า ให้หยุดแล้วเปิด `preview-web` ใหม่
- หน้าทดลองชั่วคราว เช่น หน้าลองกราฟ ให้วางใน `web/src/app/(scratch)/` ซึ่ง git ไม่เก็บ หน้าในโฟลเดอร์นี้ไม่ผ่านการเข้าระบบ
- **ตรวจหน้าจอด้วยข้อความก่อนภาพ:** screenshot หนึ่งภาพกิน context เท่ากับผลรันเทสต์ทั้งชุดหลายรอบ รอบ #37–#41 ภาพหน้าจอกินราวสองในสามของผลจากเครื่องมือทั้งหมด
  - ข้อความ ลำดับส่วน และ aria ตรวจด้วย `read_page` หรือ `get_page_text`
  - ขนาด ตำแหน่ง และการชนกันของชิ้น วัดด้วย `javascript_tool` (`getBoundingClientRect`)
  - การเลื่อนแนวนอนและ contrast ทั้งสองโหมด ให้ `pnpm test:e2e` (`layout.spec.ts`) ตรวจ
  - ถ่ายภาพเฉพาะตอนเก็บหลักฐานสุดท้ายหรือเมื่อต้องดูความสวยงาม ใช้ `scale: 0.5`

### สร้าง migration

แก้ `api/prisma/schema.prisma` แล้วสร้าง migration ด้วยคำสั่งนี้:

```sh
pnpm db:up
pnpm --filter api db:new-migration add_something   # ชื่อแบบ snake_case
pnpm --filter api db:generate
```

คำสั่งสร้างฐานข้อมูลชั่วคราวจาก `DATABASE_URL` ใน `api/.env` ใช้ migration เดิมทั้งหมดกับฐานนั้น เขียน migration ใหม่ลง `api/prisma/migrations/` แล้วลบฐานชั่วคราวทิ้ง ฐานข้อมูล `satung` และ `satung_test` จึงไม่ถูกแตะ ถ้า schema ไม่ได้เปลี่ยน จะได้ migration ว่างไว้เขียน SQL เอง

## รันเทสต์

เทสต์ของ API ยิงคำขอ HTTP เข้า API ตัวจริงที่ต่อกับ PostgreSQL จริงในฐานข้อมูล `satung_test` ต้องเปิดฐานข้อมูลก่อน:

```sh
pnpm db:up
pnpm check         # ตรวจชนิดข้อมูล lint เทสต์ และตัวตรวจเงื่อนไข บอกผลขั้นละบรรทัด หยุดที่ขั้นแรกที่ไม่ผ่าน
pnpm check --e2e   # ต่อท้ายด้วยเทสต์เบราว์เซอร์
pnpm test          # เทสต์ทั้งหมด
pnpm typecheck
pnpm lint
```

`pnpm test` รันเทสต์ของ API แล้วตามด้วยเทสต์ของ logic หน้าเว็บใน `web/src/lib` ซึ่งไม่ต้องใช้ฐานข้อมูล

รันไฟล์เดียว:

```sh
pnpm --filter api exec vitest run test/status.test.ts
pnpm --filter web exec vitest run src/lib/chart-axis.test.ts
```

### เทสต์เบราว์เซอร์

เทสต์ใน `e2e/` ใช้ Playwright บน WebKit ขนาดจอ iPhone ตรวจเส้นทางสำคัญ: เข้าระบบ บันทึกรายจ่ายแบบหารครึ่ง แก้ไข และลบรายการ แล้วดูยอดใน Dashboard กับหน้างบ และตั้ง แก้ ลบงบหมวดอื่นจนเห็นเกินงบ ส่วน `layout.spec.ts` รันบน WebKit ขนาดจอคอม ตรวจทุกจอที่ความกว้าง 390, 768 และ 1440px ว่าไม่เลื่อนแนวนอนและเห็นเมนูถูกแบบ และตรวจ contrast ของตัวหนังสือทั้งโหมดสว่างและโหมดมืด ชุดเทสต์ build API กับหน้าเว็บแล้วเปิดเองที่ port 4300 และ 3300 ใช้ฐานข้อมูล `satung_e2e` ที่สร้างให้เองถ้ายังไม่มี และล้างข้อมูลก่อนทุกเทสต์ ชื่อฐานข้อมูลต้องลงท้ายด้วย `_e2e` ไม่อย่างนั้นชุดเทสต์จะไม่ยอมรัน

```sh
pnpm db:up
pnpm --filter e2e exec playwright install webkit   # ครั้งแรกครั้งเดียว
pnpm test:e2e
```

### เวลาในเทสต์

API อ่านเวลาปัจจุบันจาก Clock (`api/src/clock.ts`) ที่เดียว ห้ามเรียก `new Date()` หรือ `Date.now()` ตรง ๆ ในกติกา เทสต์ส่ง `TestClock` เข้าไปเพื่อกำหนดเวลาเอง:

```ts
const clock = new TestClock(new Date('2026-12-31T17:30:00.000Z'));
const t = await startTestApp({ clock });
clock.set(new Date('2027-01-01T16:59:59.000Z'));
```

## ตัวแปรสภาพแวดล้อม

ความลับทั้งหมดอ่านจากตัวแปรสภาพแวดล้อม ไม่มีค่าจริงใน git ค่าใน `docker-compose.yml`, `api/.env.example` และ CI เป็นค่าสำหรับเครื่องนักพัฒนาเท่านั้น

| ตัวแปร | ใช้ที่ | ความหมาย |
| --- | --- | --- |
| `DATABASE_URL` | api | ที่อยู่ PostgreSQL (บังคับ) |
| `E2E_DATABASE_URL` | เทสต์เบราว์เซอร์ | ฐานข้อมูลของเทสต์เบราว์เซอร์ ค่าตั้งต้นคือ `satung_e2e` บน `127.0.0.1:5434` ชื่อต้องลงท้ายด้วย `_e2e` ห้ามใช้ชื่อ `localhost` (ADR 0020) |
| `PORT` | api | port ของ API ค่าตั้งต้น 4000 |
| `SESSION_COOKIE_SECURE` | api | `false` ปิด `Secure` ของ cookie session ใช้เฉพาะเทสต์เบราว์เซอร์บน http ไม่ตั้ง = `Secure` ห้ามตั้งบน VPS (ADR 0008) |
| `API_URL` | web | ที่อยู่ API ที่ server ของ Next.js เรียก ค่าตั้งต้น `http://localhost:4000` |
| `TEST_DATABASE_URL` | เทสต์ | ฐานข้อมูลของเทสต์ ค่าตั้งต้นคือ `satung_test` บน `127.0.0.1:5434` ห้ามใช้ชื่อ `localhost` (ADR 0020) |
| `E2E_API_PORT`, `E2E_WEB_PORT` | เทสต์เบราว์เซอร์ | port ที่เทสต์เบราว์เซอร์เปิด API และหน้าเว็บ ค่าตั้งต้น 4300 และ 3300 |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | docker compose | บัญชี PostgreSQL ใน Docker ค่าตั้งต้นเป็นค่าสำหรับพัฒนา |

### ทำงานหลาย worktree พร้อมกัน

เทสต์ล้างฐานข้อมูลของตัวเองก่อนทุกเทสต์ และเปิด port ตายตัว ถ้าสอง worktree รันเทสต์พร้อมกันด้วยค่าตั้งต้นจะชนกันจนล้มมั่ว ให้ worktree ที่สองตั้งค่าของตัวเองก่อนรันเทสต์ ฐานข้อมูลที่ยังไม่มีจะถูกสร้างให้เอง

```sh
export TEST_DATABASE_URL=postgresql://satung:satung-dev@127.0.0.1:5434/satung_test_b
export E2E_DATABASE_URL=postgresql://satung:satung-dev@127.0.0.1:5434/satung_b_e2e
export E2E_API_PORT=4400 E2E_WEB_PORT=3400
```

dev server สำหรับเปิดดู (`preview-api` 4100 และ `preview-web` 3100 ใน `.claude/launch.json`) ก็ใช้ port ตายตัว worktree ที่สองต้องเปิดด้วย port อื่น

## CI

GitHub Actions (`.github/workflows/ci.yml`) รัน typecheck, lint และเทสต์ของ API กับ PostgreSQL จริงทุกครั้งที่ push
