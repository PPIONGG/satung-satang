# เทสต์ API ต่อฐานข้อมูลด้วย 127.0.0.1 ไม่ใช้ชื่อ localhost

เทสต์ API สองข้อล้มเป็นบางครั้งเมื่อรันทั้งชุด (ข้อเทียบรอบก่อนหน้าใน `cycle-breakdown.test.ts` และข้อแก้กับลบพร้อมกันใน `edit-entry.test.ts`) error จริงคือ Prisma โยน `P1001 Can't reach database server at localhost:5434` หลังรอครบ 5 วินาที แล้ว `DatabaseDownFilter` ตอบ 503 ทั้งที่ฐานข้อมูลทำงานปกติ และ Postgres ไม่มี log ของ connection นั้นเลย

ผลทดลองบน Mac ของเจ้าของ (Docker Desktop, Prisma 6.19.3) เปิด `PrismaClient` ใหม่แล้วยิง 24 query พร้อมกัน วน 4 process × 1,000 รอบ:

| host ใน URL | query ที่ล้ม `P1001` |
| --- | --- |
| `localhost` | 73 จาก 96,000 |
| `127.0.0.1` | 0 จาก 96,000 |
| `[::1]` | 0 จาก 96,000 |

`getaddrinfo("localhost")` จาก Node 200,000 ครั้ง ช้าสุดแค่ 80ms ส่วน Postgres ตอบ startup message ครบทั้ง 30,000 ครั้งโดยไม่ค้าง การค้างจึงเกิดใน query engine ของ Prisma ตอนต่อด้วยชื่อที่ resolve ได้สองที่อยู่ (`::1` กับ `127.0.0.1`) ไม่ได้เกิดที่ DNS ของระบบ, Docker หรือ Postgres กลไกข้างใน engine ยังไม่ได้ตามต่อ

ค่าเริ่มต้นของ `TEST_DATABASE_URL` และค่าใน CI จึงใช้ `127.0.0.1` และมีเทสต์ใน `api/test/test-database.test.ts` ที่ล้มทันทีถ้า URL ของฐานเทสต์ใช้ชื่อ `localhost` ตัดสินใจเมื่อ 2 ธ.ค. 2026

## Considered Options

- **เพิ่ม `connect_timeout` ใน URL:** ซ่อนอาการโดยไม่แก้ต้นเหตุ และทุกครั้งที่ค้าง เทสต์จะช้าลงหลายวินาที
- **เทสต์ที่เปิด connection ใหม่ซ้ำ ๆ แล้วนับ `P1001`:** จับบั๊กจริงได้ แต่ 300 รอบใช้เวลา 14 วินาที และจับได้แค่ราว 2 ใน 3 ครั้ง แพงเกินไปสำหรับชุดเทสต์ที่รันทุกครั้ง

## Consequences

- ใครตั้ง `TEST_DATABASE_URL` เองต้องใช้ `127.0.0.1` ถ้าใช้ `localhost` เทสต์ข้อนี้จะล้มพร้อมบอกวิธีแก้ แทนที่จะล้มมั่วเป็นบางรอบ
- ค่าตั้งต้นของ `E2E_DATABASE_URL` ค่าใน CI และ `DATABASE_URL` ใน `api/.env.example` เปลี่ยนเป็น `127.0.0.1` ด้วยเมื่อ 2 ธ.ค. 2026 แต่ไม่มีเทสต์กันแบบ `TEST_DATABASE_URL` ใครตั้งเองเป็น `localhost` ยังเจออาการเดียวกันได้
