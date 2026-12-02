# Deploy ขึ้น VPS

แอปรันบน VPS ด้วย Docker Compose สองชุด:

| ชุด | ไฟล์ใน repo | อยู่บน VPS ที่ | หน้าที่ |
| --- | --- | --- | --- |
| proxy | `deploy/proxy/` | `/srv/proxy` | Caddy รับ port 80 และ 443 ออกใบรับรอง HTTPS เอง แล้วส่งต่อตามชื่อโดเมน ใช้ร่วมกันทุกโปรเจกต์บน VPS |
| สตุ้งสตางค์ | `docker-compose.prod.yml` | `/srv/satung-satang` | หน้าเว็บ, API และ PostgreSQL ไม่เปิด port ออกนอกเครื่อง มีแค่หน้าเว็บที่ต่อเข้า network `proxy` ในชื่อ `satung-web` |

ชื่อโดเมน IP และรหัสผ่านอยู่ในไฟล์ `.env` บน VPS เท่านั้น ห้ามใส่ใน git

## ตั้ง VPS ครั้งแรก

ทำครั้งเดียวต่อ VPS ต้องมี Docker และ Docker Compose บน VPS ก่อน และเปิด firewall เฉพาะ port 22, 80 และ 443

### 1. ตั้ง proxy

```sh
git clone https://github.com/PPIONGG/satung-satang.git /srv/satung-satang
mkdir -p /srv/proxy
cp -R /srv/satung-satang/deploy/proxy/. /srv/proxy/
echo "SATUNG_DOMAIN=<ชื่อโดเมนของแอป>" > /srv/proxy/.env
docker compose -f /srv/proxy/docker-compose.yml up -d
```

ชื่อโดเมนต้องชี้มาที่ IP ของ VPS ก่อน Caddy จึงจะออกใบรับรองได้ ถ้ายังไม่มีโดเมน ใช้ `<IP ที่คั่นด้วยขีด>.sslip.io` ได้ เช่น IP `203.0.113.10` ใช้ `203-0-113-10.sslip.io` ชื่อนี้ชี้มาที่ IP นั้นเองโดยไม่ต้องตั้ง DNS แต่เมื่อย้ายไปโดเมนจริงภายหลัง สมาชิกต้องติดตั้งแอปลงหน้าจอโฮมใหม่และเข้าระบบใหม่ ข้อมูลไม่หาย

### 2. ตั้งรหัสผ่านฐานข้อมูล

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > /srv/satung-satang/.env
chmod 600 /srv/satung-satang/.env
```

ใช้ค่าแบบ hex เพราะรหัสผ่านอยู่ใน `DATABASE_URL` ด้วย อักขระพิเศษจะทำให้ URL ผิด ห้ามเปลี่ยนค่านี้หลังเริ่มฐานข้อมูลแล้ว เพราะ PostgreSQL ตั้งรหัสผ่านจากค่านี้ครั้งแรกครั้งเดียว

### 3. เริ่มแอปและสร้างข้อมูลตั้งต้น

ทำตาม [Deploy เวอร์ชันใหม่](#deploy-เวอร์ชันใหม่) แล้วรัน:

```sh
cd /srv/satung-satang
docker compose -f docker-compose.prod.yml exec api node dist/cli/seed-categories.js
docker compose -f docker-compose.prod.yml exec api node dist/cli/create-member.js
```

`create-member.js` ถามรหัสผ่านทีละข้อ สมาชิกแต่ละคนควรพิมพ์รหัสผ่านของตัวเอง

### 4. ตั้งการสำรองข้อมูล

ทำตาม [`docs/backup.md`](backup.md)

## Deploy เวอร์ชันใหม่

รันจากเครื่องนักพัฒนาที่ root ของ repo โดยอยู่บน `main` ที่ push แล้ว:

```sh
pnpm deploy:vps --check
pnpm deploy:vps
```

`scripts/deploy.mjs` ทำตามลำดับนี้ และหยุดทันทีเมื่อขั้นไหนไม่ผ่าน:

1. ไม่ยอม deploy ถ้า `HEAD` ไม่ตรงกับ `origin/main` หรือ CI ของ commit นั้นยังไม่เขียว `--check` หยุดหลังขั้นนี้
2. สั่งสำรองฐานข้อมูลบน VPS
3. `git pull --ff-only` บน VPS แล้วตรวจว่าได้ commit เดียวกัน
4. `docker compose -f docker-compose.prod.yml up -d --build`
5. รอจน `/login` ตอบ 200 แล้วรอจน `/api/status` ที่ไม่มี session ตอบ 401 อย่างละไม่เกิน 15 ครั้ง ห่างกัน 2 วินาที เพราะ API อาจยังไม่พร้อมแม้หน้าเว็บขึ้นแล้ว จากนั้นพิมพ์สถานะ container กับ log ของ API

API ใช้ migration ล่าสุดกับฐานข้อมูลเองตอนเริ่ม ข้อมูลอยู่ใน volume `satung-satang_db-data` จึงไม่หายเมื่อ deploy ซ้ำหรือเริ่ม container ใหม่ ห้ามใช้ `docker compose down -v` เพราะจะลบ volume นี้

ถ้าเปลี่ยนไอคอนแอป สมาชิกต้องลบแอปออกจากหน้าจอโฮมแล้วเพิ่มใหม่จาก Safari ไอคอนบนมือถือจึงจะเปลี่ยน

## ดูและเพิ่มข้อมูลบนเว็บจริง

ใช้สองคำสั่งนี้แทนการเขียนสคริปต์ชั่วคราวหรือยิง SQL ตรง ทั้งสองต่อ VPS ผ่าน `ssh satung-vps`

**ดูข้อมูล:** ส่ง SQL ทาง stdin ฐานข้อมูลเปิดแบบอ่านอย่างเดียว คำสั่งที่เขียนข้อมูลจะถูกปฏิเสธ

```sh
echo 'select type, count(*) from "Entry" group by type;' | pnpm prod:sql
```

**เพิ่มรายการ:** เขียนไฟล์ JSON แล้วสั่งตรวจก่อน ถ้าตรวจผ่านจึงสั่ง `--apply` ซึ่งสำรองฐานข้อมูลก่อนบันทึก ทุกแถวผ่านกติกาเดียวกับ API (`api/src/entries/record-entries-from-file.ts`) ถ้าแถวไหนผิด จะไม่บันทึกสักแถว และบอกเลขแถวกับเหตุผล

```sh
pnpm prod:entries entries.json
pnpm prod:entries entries.json --apply
```

```json
{ "entries": [
  { "by": "<username>", "date": "2026-11-27", "title": "หมูกระทะ", "category": "อาหารและเครื่องดื่ม", "mealKind": "MAIN_MEAL", "amount": "856", "split": "HALF" },
  { "by": "<username>", "date": "2026-11-28", "title": "ขนม", "category": "อาหารและเครื่องดื่ม", "mealKind": "SNACK_AND_DRINK", "amount": "77", "split": { "<username>": "27", "<username อีกคน>": "50" } },
  { "by": "<username>", "date": "2026-11-27", "type": "INCOME", "title": "เงินเดือน", "category": "เงินเดือน", "amount": "27929" },
  { "by": "<username>", "date": "2026-11-30", "type": "LOAN_OUT", "title": "ให้ยืม", "amount": "1000" }
] }
```

`by` คือชื่อผู้ใช้ของสมาชิกที่เป็นคนบันทึกและเป็นเจ้าของรายรับ ให้ยืม และรับคืน ไม่ใส่ `split` = เป็นของ `by` คนเดียว · `category` ใช้ชื่อหมวดในแอป · ไฟล์ข้อมูลจริงห้ามเข้า git

## เพิ่มโปรเจกต์อื่นบน VPS เดียวกัน

1. ให้หน้าเว็บของโปรเจกต์นั้นต่อเข้า network `proxy` (external) พร้อม alias ที่ไม่ซ้ำ
2. เพิ่มไฟล์ `/srv/proxy/sites/<ชื่อโปรเจกต์>.caddy` แบบเดียวกับ `satung.caddy` และเพิ่มตัวแปรโดเมนลง `/srv/proxy/.env`
3. `docker compose -f /srv/proxy/docker-compose.yml up -d --force-recreate`

ไม่ต้องแก้ไฟล์ของสตุ้งสตางค์
