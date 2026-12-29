# Playforge — Phase 2 Handoff & Go-Live Readiness Guide (Weeks 9–16)

เอกสารนี้สรุปรายการเชื่อมต่อและเกณฑ์ตรวจสอบที่ต้องทำต่อใน **Phase 2** หลังจบต้นแบบและทดสอบกลุ่มปิดใน Phase 1 เพื่อป้องกันการเปิดรับเงินจริงหรือใช้บริการเสียเงินก่อนได้รับอนุมัติจากเจ้าของโปรเจกต์

## 1. สิ่งที่ระบบ Phase 1 จำลองไว้ และจุดสลับเป็นบริการจริง

| ส่วนงาน | Phase 1 (Local Dev Mock) | Phase 2 (Production Adapter) | ไฟล์/จุดเชื่อมต่อหลัก |
|---|---|---|---|
| **ฐานข้อมูล** | SQLite (`node:sqlite`) ใน `.playforge-data/playforge.sqlite` | Supabase PostgreSQL (`supabase/migrations/0001_initial_schema.sql`) | `playforge-web/src/lib/db.ts` |
| **สมาชิก & Auth** | Cookie Session (`HttpOnly`, `scrypt`) + กู้รหัสผ่านจำลอง | Supabase Auth (`@supabase/ssr`) | `playforge-web/src/lib/auth.ts` |
| **ที่เก็บไฟล์เกม** | โฟลเดอร์ `quarantine/` และ `published/` ในเครื่อง + HMAC Signed Token | Cloudflare R2 (2 Buckets แยก) + Cloudflare Workers ตรวจสิทธิ์ | `playforge-web/src/lib/storage.ts` |
| **สแกนมัลแวร์** | Mock ClamAV Scanner (ตรวจขนาด ชนิดไฟล์ EICAR/marker) | ClamAV Worker แยกออกจากเว็บเซิร์ฟเวอร์ร้าน | `playforge-web/src/lib/storage.ts` |
| **รับชำระเงิน** | Mock Provider พร้อม HMAC Webhook (`POST /api/payments/webhook`) | ผู้ให้บริการรับเงินไทย (PromptPay + บัตร) ในโหมด Sandbox ก่อน Live | `playforge-web/src/app/api/payments/webhook/route.ts` |
| **Web Game Sandbox** | `<iframe sandbox="allow-scripts">` (opaque `null` origin) + CSP | โดเมนแยกต่างหาก (`NEXT_PUBLIC_WEB_GAME_ORIGIN`) + Workers Token | `playforge-web/src/app/play/[buildId]/page.tsx` |

## 2. ลำดับงาน Phase 2 (Weeks 9–16) ที่ต้องทำก่อนเปิดขายจริง

### สัปดาห์ 9 — คัดเลือกผู้ให้บริการรับชำระเงิน
- ขอเงื่อนไขเป็นลายลักษณ์อักษรสำหรับตลาดเกมดิจิทัลในไทย:
  - การรองรับ **PromptPay** และ **บัตรเครดิต/เดบิต**
  - การตรวจยืนยันตัวตนผู้ขาย (KYC / Sub-merchant / Marketplace Split)
  - อัตราค่าธรรมเนียมต่อรายการ (% + ค่าคงที่), รอบเงินเข้า, เงินสำรอง (Rolling Reserve), เงื่อนไขคืนเงินและ Chargeback/Dispute
- นำตัวเลขจริงใส่ในหน้า `/admin/calculator` เพื่อคำนวณส่วนเหลือต่อชุดและจุดคุ้มทุน

### สัปดาห์ 10 — ยืนยันตัวตนผู้ขาย (Seller KYC)
- ผูก `sellers.provider_seller_ref` และ `sellers.kyc_status` กับ Sandbox ของผู้ให้บริการ
- ป้องกันไม่ให้ร้านที่ `kyc_status != 'verified'` เปิดขายรับเงินจริงหรือเข้าคิวโอนเงิน

### สัปดาห์ 11 — รับชำระเงินจริงใน Sandbox
- สร้างคำสั่งซื้อจากราคาฝั่งเซิร์ฟเวอร์เสมอ (ระบบปัจจุบันบังคับแล้วใน `POST /api/orders`)
- ทดสอบกรณี: ยอดเงินไม่ตรง, สกุลเงินไม่ใช่ `THB`, Webhook ล่าช้า, Webhook ซ้ำ, ลำดับ Event สลับกัน

### สัปดาห์ 12–14 — บัญชี คอมมิชชัน คืนเงิน และรอบจ่าย
- ยืนยันอัตราค่าคอมมิชชันจริง (ปัจจุบันใช้สมมติฐานจำลอง `15%`) และผู้รับภาระค่าธรรมเนียมรับชำระ
- กระทบยอด `ledger_entries` (หน่วยสตางค์) กับรายงาน Payout/Settlement ของผู้ให้บริการ
- ทดสอบการคืนเงินทั้งก่อนจ่ายผู้ขาย (`before_payout`) และหลังจ่ายผู้ขาย (`after_payout`) รวมถึงป้องกันการหักซ้ำและโอนซ้ำ

### สัปดาห์ 15–16 — ซ้อมเหตุขัดข้องและทดลองเปิดขายจำกัด
- ซ้อมกู้คืนฐานข้อมูลจาก Backup
- ซ้อมปิดการซื้อชั่วคราว (Kill-switch), ระงับบิลด์ที่มีปัญหา และแจ้งเตือนผู้ซื้อ
- เปิดขายแบบจำกัดเฉพาะร้านที่ผ่าน KYC + กำหนดเพดานธุรกรรมรายวันร่วมกับเจ้าของ

## 3. เกณฑ์กฎหมาย ภาษี และแหล่งตรวจสอบ (อ้างอิง Section 08)
- ตรวจสอบบทบาทแพลตฟอร์มรับเงิน/การจัดสรรเงินให้ผู้ขาย: [ธนาคารแห่งประเทศไทย — Payment Act FAQ](https://www.bot.or.th/th/our-roles/payment-systems/payment-act-oversight/payment-faq0.html)
- ประเมินหน้าที่แพลตฟอร์มดิจิทัล (DPS): [ETDA DPS Assessment](https://eservice.etda.or.th/dps-assessment)
- อัตราอ้างอิงช่องทางรับชำระในไทย: [Stripe Thailand Local Payment Methods](https://stripe.com/th/pricing/local-payment-methods)
- จัดทำข้อตกลงผู้ซื้อ ข้อตกลงผู้ขาย นโยบาย PDPA เอกสารภาษี/ใบเสร็จรับเงิน และช่องทางแจ้งละเมิดลิขสิทธิ์ก่อนรับเงินจริง
