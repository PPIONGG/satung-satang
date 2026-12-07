# Deploy อัตโนมัติด้วย GitHub Actions หลัง CI ผ่าน แต่ migration ต้องสั่งเอง

เดิม deploy ด้วย `pnpm deploy:vps` จากเครื่องนักพัฒนาทุกครั้ง commit ที่ CI เขียวแล้วจึงค้างอยู่บน `main` จนกว่าจะมีคนจำได้ว่าต้องสั่ง ตอนนี้ workflow `Deploy` รันหลัง CI บน `main` ผ่าน แล้ว SSH เข้า VPS ด้วย key ที่ `authorized_keys` บังคับให้รันได้แค่ `deploy/vps/deploy.sh --from-ci` สคริปต์นี้ทำขั้นเดียวกับที่ `pnpm deploy:vps` ใช้ (สำรองฐาน, merge แบบ fast-forward, build, รอ `/login` และ `/api/status`) แต่ถ้ามี migration ใหม่จะหยุดและให้คน deploy เอง เจ้าของเลือกเมื่อ 2 ธ.ค. 2026 หลังดูว่าที่อื่นทำกันอย่างไร

แบบที่ใช้ตรงกับ Heroku, Render และ Railway ซึ่ง deploy หลัง CI ผ่านด้วย webhook หรือ CI เอง ส่วนการหยุดเมื่อมี migration มาจากที่ API รัน migration ตอนเริ่ม ถ้า migration ล้ม API ตัวใหม่จะไม่ขึ้นและเว็บล่มจนกว่าจะมีคนแก้ จึงให้มีคนเฝ้าทุกครั้งที่โครงสร้างฐานเปลี่ยน

commit ที่ไม่แตะสิ่งที่ build เป็น image จะเลื่อน checkout บน VPS โดยไม่ build ใหม่ รายการ path ใน `deploy/vps/classify-changes.sh` ต้องตรงกับที่ `api/Dockerfile`, `web/Dockerfile` และ `.dockerignore` ใช้ build image

## จำ commit ที่ deploy สำเร็จแยกจาก checkout

สคริปต์ต้อง merge ไปที่ commit ใหม่ก่อน build จึงจะ build โค้ดใหม่ได้ ถ้า build หรือการเช็กสถานะล้ม `HEAD` ของ checkout จะค้างอยู่ที่ commit ที่ยังไม่ได้ขึ้น ถ้าใช้ `HEAD` เป็นจุดเทียบ migration ของ commit ที่ล้มจะหลุดจากการเช็กในรอบถัดไป แล้วขึ้นฐานเองตอน API เริ่มโดยไม่มีคนเฝ้า รีวิวก่อนปิดงานเจอข้อนี้

สคริปต์จึงเก็บ commit ที่ deploy สำเร็จล่าสุดไว้ใน `.git/deployed-commit` บน VPS เขียนไฟล์นี้หลังเช็ก `/login` กับ `/api/status` ผ่านเท่านั้น แล้วเทียบไฟล์ที่เปลี่ยนจาก commit นี้ ไม่ใช่จาก `HEAD` deploy ที่ล้มจึงสั่งซ้ำได้ และ commit ถัดไปยังเห็น migration ที่ค้างอยู่

## กันสคริปต์ทำงานผิดเงียบ ๆ

- **ไม่เดา commit ที่ขึ้นอยู่:** ถ้าไม่มี `.git/deployed-commit` สคริปต์หยุด ไม่ถอยไปใช้ `HEAD` เพราะ `HEAD` อาจค้างอยู่ที่ commit ที่ deploy ล้ม ครั้งแรกให้คนตรวจเว็บแล้วเขียน commit ที่ขึ้นอยู่ลงไฟล์เอง
- **lock:** `.git/deploy.lock` สร้างด้วย `mkdir` ซึ่งสำเร็จได้ทีละคน auto deploy กับ deploy ด้วยมือจึงไม่ชนกัน lock ที่ค้างนานเกิน 60 นาที (เกินเวลา 20 นาทีที่ workflow ให้) ถือว่าค้างจากสคริปต์ที่ตายไปแล้ว และถูกลบให้เอง
- **backup ต้องมีไฟล์ใหม่จริง:** หลังสั่ง `satung-backup.service` ต้องเจอไฟล์ `satung-*.dump` ที่ใหม่กว่าตอนเริ่ม ไม่อย่างนั้นหยุดก่อนแตะ checkout
- **เช็กผลทุกคำสั่งย่อยใน `$(...)` ด้วย `|| stop`:** bash ปิด `set -e` ใน command substitution และ bash 3.2 บน Mac ที่ใช้รันเทสต์ไม่มี `inherit_errexit`
- **ตัวแยกประเภทไฟล์:** ใช้ฉบับที่อยู่ใน checkout บน VPS เหมือน `deploy.sh` ถ้าตอบค่าที่ไม่รู้จัก สคริปต์หยุด ไม่ build ต่อ
- **ลบแคชการ build เป็นข้อยกเว้น:** หลังเว็บขึ้นและบันทึก commit แล้ว สคริปต์ลบแคชการ build ของ Docker ที่ไม่ถูกใช้เกิน 7 วัน ถ้าลบไม่สำเร็จ สคริปต์พิมพ์เตือนและยังนับว่า deploy ผ่าน เพราะเว็บขึ้นแล้ว การจบด้วยความล้มเหลวจะทำให้คนเข้าใจว่า deploy ล้มและสั่งซ้ำ (เพิ่มเมื่อ 8 ธ.ค. 2026)
- **`exec </dev/null` ต้นฟังก์ชัน `main`:** `pnpm deploy:vps` ส่งสคริปต์ทาง stdin ให้ `bash -s` ถ้าคำสั่งข้างใน เช่น `docker` อ่าน stdin จะกินบรรทัดที่เหลือของสคริปต์ไป
- **`main "$@"` แล้ว `exit` บรรทัดสุดท้าย:** bash อ่านไฟล์ทีละช่วงระหว่างรัน ส่วน `git merge` เปลี่ยนไฟล์ `deploy.sh` ที่กำลังรันอยู่ การห่อทุกอย่างใน `main` ทำให้ bash อ่านจบทั้งฟังก์ชันก่อนเริ่มทำงาน

## Considered Options

- **VPS ดึงเองด้วย systemd timer:** ไม่ต้องเก็บ key ใน GitHub แต่ไม่พบบริษัทหรือเครื่องมือทางการที่ใช้แบบนี้ในขนาดนี้ การเช็ก CI, การแจ้งเตือน และประวัติ ต้องสร้างเองหมด Watchtower ซึ่งเป็นตัวที่ใกล้ที่สุดเลิกพัฒนาแล้วเมื่อ ธ.ค. 2025
- **ให้คนกดอนุมัติทุก deploy (required reviewers ของ environment):** เปิดเพิ่มได้ทีหลังในหน้า environment โดยไม่ต้องแก้โค้ด
- **คงสั่งเองแบบ Kamal:** ง่ายสุด แต่ไม่แก้ปัญหาที่ต้องจำว่าต้องสั่ง
- **ให้ migration ขึ้นเองด้วย:** platform ส่วนใหญ่ทำ แต่ platform เหล่านั้นรัน migration เป็นขั้นแยกที่ยกเลิก deploy ได้ถ้าล้ม ของเราไม่มีขั้นนั้น

## Consequences

- GitHub ถือ private key ที่เข้า VPS ในฐานะ root ได้ แต่ทำได้แค่สั่ง deploy commit ที่เป็นปลายสุดของ `main` ไม่ได้ shell
- `deploy.sh` และตัวแยกประเภทไฟล์ที่ workflow รันคือฉบับที่อยู่บน VPS ก่อน deploy ฉบับใหม่จึงมีผลตั้งแต่รอบถัดไป ส่วน `pnpm deploy:vps` ส่ง `deploy.sh` จากเครื่องไปรัน แต่ยังใช้ตัวแยกประเภทไฟล์บน VPS
- `pnpm deploy:vps --rebuild` บังคับ build ใหม่แม้ commit นั้นขึ้นอยู่แล้ว ใช้เมื่อ container มีปัญหาโดยโค้ดไม่ได้เปลี่ยน
- commit ที่มี migration ทำให้ workflow ขึ้นสีแดงตั้งใจ เพื่อให้ GitHub ส่งอีเมลเตือนว่าต้อง deploy ด้วยมือ
- ถ้า deploy ล้มหลัง build ไม่มีการย้อนเอง container อาจเป็นตัวที่พังอยู่ ต้องแก้แล้ว push ใหม่ หรือสั่ง deploy ซ้ำ
