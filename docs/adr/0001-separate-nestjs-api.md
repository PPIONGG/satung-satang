# แยก API เป็น NestJS ออกจากหน้าเว็บ Next.js

แอปนี้มีผู้ใช้สองคน ซึ่ง Next.js ตัวเดียวทำทั้งหน้าเว็บและ API ได้ แต่เราเลือกแยก API เป็น NestJS ต่อกับ PostgreSQL ผ่าน Prisma เพราะเป้าหมายรองของโปรเจกต์คือฝึก backend: ออกแบบ API, auth และการเทสต์ผ่าน HTTP ตัดสินใจเมื่อ 30 พ.ย. 2026

## Considered Options

- **Next.js ตัวเดียว:** เสร็จเร็วกว่าราว 1.5 ถึง 2 เท่า และ deploy ง่ายกว่า แต่ได้ฝึก backend น้อย

## Consequences

- ต้องรันและ deploy สอง service และจัดการ session ข้าม service
- กติกาการเงินทั้งหมดอยู่ใน API หน้าเว็บไม่คำนวณยอดเอง
- เทสต์หลักยิงผ่าน HTTP ของ API ต่อกับ PostgreSQL จริง
