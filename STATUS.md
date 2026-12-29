# Playforge — สถานะการพัฒนา (STATUS.md)

อัปเดตล่าสุด: 2026-12-29  
โหมดการทำงาน: **`PLAYFORGE_MODE=mock` / `PLAYFORGE_PAYMENT_MODE=mock` (แยกโหมดจำลองออกจากเงินจริง 100%)**

---

## 1. ผลการตรวจสอบที่รันจริงแล้ว (Verified)

- **`npm run build` (Next.js 16.5.3 Turbopack + TypeScript 5):** **ผ่าน (Exit code 0)**
  - คอมไพล์ครบ **52 Routes** (18 หน้าเว็บ + 34 API endpoints) โดยไม่มี TypeScript error และไม่มี Turbopack warning
  - ทำงานแบบออฟไลน์ 100% (0 MB download เพิ่มเติมหลังติดตั้ง `node_modules`)
- **`node scripts/verify-phase1.mjs` (ชุดทดสอบอัตโนมัติ 0 MB Download รันกับเซิร์ฟเวอร์จริงบนฐานข้อมูลแยก):** **ผ่านครบ 12/12 กลุ่มทดสอบ (Exit code 0)**
  1. `Week 1 & 3`: `GET /api/games` คืน 5 เกมเผยแพร่, ซ่อนเกมร่าง `shadow-protocol-draft`, และตัวกรองทำงานถูกต้อง
  2. `Week 2`: สมัครสมาชิก, กู้บัญชี, และยืนยันว่าบัญชีทั่วไปอนุมัติร้านตนเองไม่ได้ (`403`)
  3. `Week 3`: การแยกสิทธิ์ข้ามผู้ขาย — แก้ไขเกมหรือดูรายงานยอดขายข้ามร้านไม่ได้ (`403`)
  4. `Week 4`: บิลด์ Quarantine เข้าถึงจากหน้าร้านไม่ได้ (`403`) และไฟล์ EICAR ถูกจับเป็น `infected`/`rejected`
  5. `Week 5`: เดโมเว็บเปิดได้สำหรับทุกคนพร้อม CSP `sandbox allow-scripts` (ไม่มี `allow-same-origin`) แต่เกมเว็บเต็มถูกบล็อก (`401`/`403`)
  6. `Week 6`: ดาวน์โหลด Windows `.zip` พร้อม `X-Playforge-SHA256`, โทเคนหมดอายุถูกปฏิเสธ (`403`), และย้อนรุ่น Rollback สำเร็จ
  7. `Week 7`: Idempotency Key กันคำสั่งซื้อซ้ำ, Webhook ลายเซ็นผิด (`401`), ยอดไม่ตรง (`400`), Webhook ซ้ำได้สิทธิ์เดียว, คืนเงินระงับสิทธิ์ทันทีและกันคืนซ้ำ (`409`), รอบจ่ายกันจ่ายซ้ำ (`400`)
  8. `Section 07`: เครื่องคำนวณรายได้และจุดคุ้มทุนหน่วยสตางค์ตรงตามตัวอย่าง และเตือนเกมราคาต่ำที่มีค่าธรรมเนียมคงที่
  9. `Phase 2 Readiness (Weeks 10/15/16 & Sec 08)`: Kill-Switch หยุดการซื้อคืน `503`, KYC Gate บล็อกร้านไม่ `verified` (`403`), Backup JSON ตัด `password_hash`/`sessions`, แบบฟอร์มแจ้งละเมิดลิขสิทธิ์/อุทธรณ์ทำงานจริง
  10. `Phase 2 (Weeks 12–13)`: ระบบตรวจกระทบยอดบัญชีอัตโนมัติผ่าน 100% และบันทึกข้อพิพาท Chargeback สำเร็จ
  11. `Phase 3`: รายการโปรด (Wishlist) เพิ่ม/ดู/ลบได้จริง และโปรโมชันลดราคา `DEMOFEST20` (`-20%`) ถูกคำนวณฝั่งเซิร์ฟเวอร์ตอนสร้างคำสั่งซื้อถูกต้อง (`฿249 → ฿199.20`)
  12. `Phase 4`: Windows Launcher Update Manifest (`GET /api/launcher/manifest/game-00001`) คืนรุ่นล่าสุด `v1.1.0`, SHA-256 64 หลัก และรุ่นย้อนกลับ `v1.0.0` ถูกต้อง

---

## 2. สรุปรายการงานครบทั้ง 4 เฟส (Software & Migrations)

- **Phase 1 (Weeks 1–8):** หน้าร้าน `/`, ค้นหา/กรอง `/games`, รายละเอียด `/games/[slug]`, เดโม/เกมเว็บ Sandbox `/play/[buildId]`, ชำระเงินจำลอง `/checkout/[slug]`, คลังเกม/คืนเงิน `/library`, สมาชิก `/auth`, พอร์ทัลผู้พัฒนา `/studio`, ศูนย์ผู้ดูแล `/admin`, การเงิน `/admin/finance`, เครื่องคำนวณเจ้าของ `/admin/calculator`, รายงาน Closed Beta `/admin/analytics`
- **Phase 2 (Weeks 9–16 — โหมดปลอดภัยพร้อมต่อบริการจริง):**
  - ศูนย์ควบคุมฉุกเฉิน `/admin/operations` (Kill-Switch, เพดานยอดขายรายวัน, ตัวล็อก KYC, Backup Snapshot JSON)
  - ศูนย์เปรียบเทียบผู้ให้บริการรับเงินไทย, กระทบยอดอัตโนมัติ & คิวข้อพิพาทใน `/admin/growth`
  - หน้าข้อตกลงผู้ซื้อ-ผู้ขาย นโยบายคืนเงิน PDPA และแจ้งละเมิดลิขสิทธิ์/อุทธรณ์ `/legal`
  - Migrations PostgreSQL/Supabase: `0001_initial_schema.sql`, `0002_phase2_readiness.sql`, `0003_phase3_and_phase4.sql`
- **Phase 3 (Growth & Retention):**
  - รายการโปรด `/wishlist` + ปุ่มหัวใจบนหน้าเกม
  - ระบบโปรโมชันส่วนลด (จัดการใน `/admin/growth` และคำนวณราคาฝั่งเซิร์ฟเวอร์อัตโนมัติ)
  - หน้ากิจกรรมเทศกาลเดโม `/fest`
- **Phase 4 (Windows Launcher Readiness):**
  - API Update Manifest (`GET /api/launcher/manifest/[gameId]`) + ตัวประเมินความคุ้มค่า Launcher ROI ใน `/admin/growth`

---

## 3. สิ่งที่ยังต้องรอการตัดสินใจ/ดำเนินการจริงจากเจ้าของ (ไม่ทำแทนอัตโนมัติตามกฎ)

- **ห้ามเปิดเงินจริง / บริการเสียเงินจนกว่าเจ้าของจะอนุมัติ:** การต่อผู้ให้บริการรับเงินจริง (Stripe/Omise/2C2P), สัญญาทางกฎหมาย/BOT/ETDA/ภาษี, การต่อ Supabase/R2/ClamAV จริง และการเชิญผู้ทดสอบกลุ่มปิด 30 คน
- **Browser UI E2E (`npx playwright test`):** ตั้งค่า `playwright.config.ts` ใช้ Microsoft Edge ที่มีใน Windows แล้ว สามารถสั่งรันตรวจ UI 390px/1440px ได้ทุกเมื่อโดยไม่ต้องโหลด Chromium
