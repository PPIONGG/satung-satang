# Deploy อัตโนมัติด้วย GitHub Actions หลัง CI ผ่าน แต่ migration ต้องสั่งเอง

เดิม deploy ด้วย `pnpm deploy:vps` จากเครื่องนักพัฒนาทุกครั้ง commit ที่ CI เขียวแล้วจึงค้างอยู่บน `main` จนกว่าจะมีคนจำได้ว่าต้องสั่ง ตอนนี้ workflow `Deploy` รันหลัง CI บน `main` ผ่าน แล้ว SSH เข้า VPS ด้วย key ที่ `authorized_keys` บังคับให้รันได้แค่ `deploy/vps/deploy.sh --from-ci` สคริปต์นี้ทำขั้นเดียวกับที่ `pnpm deploy:vps` ใช้ (สำรองฐาน, merge แบบ fast-forward, build, รอ `/login` และ `/api/status`) แต่ถ้ามี migration ใหม่จะหยุดและให้คน deploy เอง เจ้าของเลือกเมื่อ 2 ธ.ค. 2026 หลังดูว่าที่อื่นทำกันอย่างไร

แบบที่ใช้ตรงกับ Heroku, Render และ Railway ซึ่ง deploy หลัง CI ผ่านด้วย webhook หรือ CI เอง ส่วนการหยุดเมื่อมี migration มาจากที่ API รัน migration ตอนเริ่ม ถ้า migration ล้ม API ตัวใหม่จะไม่ขึ้นและเว็บล่มจนกว่าจะมีคนแก้ จึงให้มีคนเฝ้าทุกครั้งที่โครงสร้างฐานเปลี่ยน

commit ที่ไม่แตะสิ่งที่ build เป็น image จะเลื่อน checkout บน VPS โดยไม่ build ใหม่ รายการ path ใน `deploy/vps/classify-changes.sh` ต้องตรงกับที่ `api/Dockerfile` และ `web/Dockerfile` copy เข้า image

## Considered Options

- **VPS ดึงเองด้วย systemd timer:** ไม่ต้องเก็บ key ใน GitHub แต่ไม่พบบริษัทหรือเครื่องมือทางการที่ใช้แบบนี้ในขนาดนี้ การเช็ก CI, การแจ้งเตือน และประวัติ ต้องสร้างเองหมด Watchtower ซึ่งเป็นตัวที่ใกล้ที่สุดเลิกพัฒนาแล้วเมื่อ ธ.ค. 2025
- **ให้คนกดอนุมัติทุก deploy (required reviewers ของ environment):** เปิดเพิ่มได้ทีหลังในหน้า environment โดยไม่ต้องแก้โค้ด
- **คงสั่งเองแบบ Kamal:** ง่ายสุด แต่ไม่แก้ปัญหาที่ต้องจำว่าต้องสั่ง
- **ให้ migration ขึ้นเองด้วย:** platform ส่วนใหญ่ทำ แต่ platform เหล่านั้นรัน migration เป็นขั้นแยกที่ยกเลิก deploy ได้ถ้าล้ม ของเราไม่มีขั้นนั้น

## Consequences

- GitHub ถือ private key ที่เข้า VPS ในฐานะ root ได้ แต่ทำได้แค่สั่ง deploy commit ที่เป็นปลายสุดของ `main` ไม่ได้ shell
- `deploy.sh` ที่ workflow รันคือฉบับที่อยู่บน VPS ก่อน deploy ฉบับใหม่ของสคริปต์จึงมีผลตั้งแต่รอบถัดไป ส่วน `pnpm deploy:vps` ส่งฉบับจากเครื่องไปรัน
- commit ที่มี migration ทำให้ workflow ขึ้นสีแดงตั้งใจ เพื่อให้ GitHub ส่งอีเมลเตือนว่าต้อง deploy ด้วยมือ
- ถ้า deploy ล้มหลัง build ไม่มีการย้อนเอง ต้องแก้แล้ว push ใหม่ หรือย้อน commit แล้ว deploy ด้วยมือ
