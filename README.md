# เว็บแอพบันทึกข้อมูลหลังคาเรือน ตำบลคำใหญ่

ชุดไฟล์นี้ออกแบบสำหรับนำไปวางใน Google Apps Script และเก็บข้อมูลใน Google Sheet ID:

`1OyR00HAGAlpgWJBleKGD8HZuAvRI1S7bvEzHchlWpwk`

## ไฟล์

- `Code.gs` หลังบ้าน เชื่อม Google Sheet, login, สิทธิ์ผู้ใช้, logger, dashboard
- `Index.html` หน้าเว็บมือถือสำหรับ อสม./เจ้าหน้าที่/admin

## วิธีติดตั้ง

1. เปิด [script.google.com](https://script.google.com)
2. สร้าง Apps Script project ใหม่
3. สร้าง/แทนที่ไฟล์ `Code.gs` ด้วยไฟล์ในโฟลเดอร์นี้
4. สร้างไฟล์ HTML ชื่อ `Index` แล้ววางเนื้อหาจาก `Index.html`
5. กด Run ฟังก์ชัน `setup` ครั้งแรก และอนุญาตสิทธิ์ Google Sheet
6. Deploy > New deployment > Web app
7. ตั้งค่า Execute as: Me และ Who has access: ตามนโยบายหน่วยงาน

## บัญชีเริ่มต้น

- Username: `admin`
- Password: `123456`

หลังเข้าใช้งานครั้งแรกควรเปลี่ยนรหัสผ่าน และให้ admin อนุมัติบัญชี อสม./เจ้าหน้าที่ก่อนใช้งานจริง

## โครงสร้างชีตที่ระบบสร้างอัตโนมัติ

- `Users`
- `Houses`
- `People`
- `Logs`
- `Visits`
- `Sessions`

## สิทธิ์ข้อมูล

- อสม. เห็นเฉพาะบ้านและประชาชนที่ตนเองบันทึก
- admin และเจ้าหน้าที่ รพ.สต. เห็นข้อมูลทุกหมู่บ้าน
- ระบบป้องกันบ้านเลขที่ซ้ำกันภายในหมู่บ้านเดียวกัน
- การลบบ้านเลขที่จะลบประชาชนที่ผูกกับบ้านนั้นด้วย และมี popup ยืนยันก่อนลบ

## ติดตั้งบนมือถือแบบ PWA

ไฟล์ที่เกี่ยวข้อง:

- `manifest.webmanifest`
- `sw.js`
- `icons/icon-192.svg`
- `icons/icon-512.svg`
- `icons/maskable-512.svg`

ข้อกำหนด:

- ต้องเปิดผ่าน `https://` เช่น Google Apps Script Web app หรือ web server ที่มี HTTPS
- การเปิดแบบ `file://` ใช้ดูไฟล์ได้บางส่วน แต่ไม่สามารถติดตั้งเป็น PWA ได้เต็มรูปแบบ

Android/Chrome:

1. เปิด URL ของ Web app
2. กดเมนูจุดสามจุด
3. เลือก `ติดตั้งแอป` หรือ `Add to Home screen`

iPhone/Safari:

1. เปิด URL ของ Web app
2. กดปุ่ม Share
3. เลือก `Add to Home Screen`

## กลุ่มวัยใน Dashboard

- วัยเด็กปฐมภูมิ: 0-5 ปี
- วัยเรียน: 6-12 ปี
- วัยรุ่น: 13-19 ปี
- วัยทำงาน: 20-59 ปี
- วัยผู้สูงอายุ: 60 ปีขึ้นไป
