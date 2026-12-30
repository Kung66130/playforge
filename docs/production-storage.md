# ตั้งค่าฐานข้อมูลและไฟล์เกม Playforge

1. ใช้ฐานข้อมูลทดสอบว่างก่อน รันไฟล์ `supabase/playforge-runtime.sql` ด้วยบัญชีที่มีสิทธิ์สร้าง schema ระบบใช้ schema `playforge` แยกจากตารางเดิมใน public และไม่คัดลอกข้อมูล SQLite อัตโนมัติ
2. ตั้ง `DATABASE_URL` ฝั่งเซิร์ฟเวอร์เป็น PostgreSQL แบบ direct ที่รองรับ startup options และ TLS ให้ผู้ใช้ฐานข้อมูลมีสิทธิ์ใช้งาน schema และตาราง ตรวจว่า `/api/health` รายงาน postgresql_connected ฐานใหม่นี้ไม่มีบัญชีตัวอย่าง ให้สมัครสมาชิกแล้วกำหนดบทบาท admin ให้บัญชีเจ้าของที่ตรวจสอบแล้วใน playforge.profiles
3. สร้าง R2 bucket ส่วนตัวสองใบ แยกไฟล์รอตรวจและไฟล์เผยแพร่ ตั้ง R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_QUARANTINE_BUCKET และ R2_PUBLISHED_BUCKET ตาม .env.example ต้องอ่านและเขียนได้ทั้งสองใบ ไฟล์เดิมบนดิสก์ต้องย้ายตาม storage_key ก่อนสลับระบบ
4. ตั้ง CLAMAV_HOST เป็นชื่อโฮสต์ของ clamd ในเครือข่ายภายใน และ CLAMAV_PORT เป็นพอร์ต TCP เช่น 3310 ตั้ง StreamMaxLength ให้รองรับขนาดอัปโหลดสูงสุด 50 MiB ระบบรอผลไม่เกิน 30 วินาที การอัปโหลดบน Render หรือเมื่อใช้ PostgreSQL หรือ R2 ต้องมีเครื่องสแกน
5. ใช้ PLAYFORGE_PAYMENT_MODE=mock ระหว่างทดสอบ ตั้งค่าคีย์ลับเฉพาะระบบแทนค่าตัวอย่าง ทดสอบอัปโหลด อนุมัติ ดาวน์โหลด และเปรียบเทียบ SHA-256 กับต้นฉบับก่อนเปิดรับผู้ใช้ การแสดงผล configured ใน health แสดงว่ามีการตั้งค่าเท่านั้น

รัน `npm run test:adapters` จาก playforge-web เพื่อทดสอบด้วย PGlite, S3 จำลอง และเซิร์ฟเวอร์ TCP จำลองบนเครื่อง โดยไม่ใช้บัญชีภายนอก
