# สำรองและกู้คืนฐานข้อมูล

วิธีที่เลือกและเหตุผลอยู่ใน ADR 0016 สคริปต์ทั้งหมดอยู่ใน `deploy/backup/`

| ที่ | path | เก็บ | ทำโดย |
| --- | --- | --- | --- |
| VPS | `/srv/backups/satung/satung-<เวลา UTC>.dump` | 14 วัน | `satung-backup.timer` ทุกคืน 03:00 เวลาไทย |
| Mac ของเจ้าของ | `~/Backups/satung-satang/` | 90 วัน | launchd `com.satung-satang.pull-backups` ทุกวัน 09:00 และเมื่อล็อกอิน |

## ติดตั้งครั้งแรก

บน VPS หลังทำตาม `docs/deploy.md` แล้ว:

```sh
cp /srv/satung-satang/deploy/backup/satung-backup.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now satung-backup.timer
```

บน Mac ที่ตั้ง SSH ชื่อ `satung-vps` ไว้ใน `~/.ssh/config` แล้ว:

```sh
deploy/backup/install-mac-pull.sh
```

## ตรวจว่าสำรองอยู่

```sh
ssh satung-vps 'systemctl list-timers satung-backup.timer; ls -lt /srv/backups/satung | head -5'
tail -5 ~/Backups/satung-satang/pull.log
```

สั่งสำรองทันทีโดยไม่รอเวลา: `ssh satung-vps systemctl start satung-backup.service`

## กู้คืน

`restore-db.sh <ไฟล์ .dump> <ชื่อฐานข้อมูล>` ตรวจว่าไฟล์อ่านได้ก่อนเริ่ม ถ้าชื่อฐานข้อมูลไม่ใช่ `satung` จะกู้ลงฐานแยกโดยไม่แตะข้อมูลจริง

### 1. ทดลองกู้ลงฐานแยกก่อนเสมอ

```sh
ssh satung-vps
cd /srv/satung-satang
deploy/backup/restore-db.sh /srv/backups/satung/<ไฟล์>.dump satung_restore_check
deploy/backup/compare-db.sh satung satung_restore_check
```

`compare-db.sh` พิมพ์จำนวนแถวและ md5 ของทุกตาราง แล้วบอกว่าสองฐานตรงกันหรือไม่ ถ้าฐานจริงพังอยู่ ให้ดูจำนวนแถวที่พิมพ์ออกมาว่าเป็นข้อมูลถึงวันไหน

### 2. กู้ทับข้อมูลจริง

```sh
deploy/backup/restore-db.sh /srv/backups/satung/<ไฟล์>.dump satung
```

สคริปต์ให้พิมพ์ `yes` ยืนยัน แล้วหยุดหน้าเว็บกับ API ลบฐาน `satung` สร้างใหม่จากไฟล์ แล้วเปิดหน้าเว็บกับ API กลับ รายการที่บันทึกหลังเวลาของไฟล์จะหาย สมาชิกต้องเข้าระบบใหม่ถ้า session ของตัวเองไม่อยู่ในไฟล์

ลบฐานทดลองเมื่อเสร็จ: `docker compose -f docker-compose.prod.yml exec -T db psql -U satung -d postgres -c "DROP DATABASE satung_restore_check"`

### กู้จากสำเนาบน Mac

ใช้เมื่อสำเนาบน VPS หายด้วย เช่น VPS ใหม่ ตั้ง VPS ตาม `docs/deploy.md` ก่อน แล้วส่งไฟล์ขึ้นไปกู้:

```sh
scp ~/Backups/satung-satang/<ไฟล์>.dump satung-vps:/tmp/
ssh -t satung-vps /srv/satung-satang/deploy/backup/restore-db.sh /tmp/<ไฟล์>.dump satung
```

## ทดลองกู้คืนแล้ว

1 ธ.ค. 2026: สำรองบน VPS แล้วกู้ลง `satung_restore_check` ทั้งจากไฟล์บน VPS และจากสำเนาที่ดึงมา Mac แล้วส่งกลับขึ้นไป `compare-db.sh` ได้ผลตรงกันทุกตาราง (issue #28)
