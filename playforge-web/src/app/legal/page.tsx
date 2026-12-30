import { LegalReportForm } from "@/components/LegalReportForm";
import { listPublishedGames } from "@/lib/queries";
import { getSystemControls } from "@/lib/system";

export const dynamic = "force-dynamic";

export default async function LegalPage() {
  const games = (await listPublishedGames()).map((g) => ({
    id: g.id,
    title: g.title,
    gameCode: g.gameCode,
  }));
  const controls = await getSystemControls();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <span className="rounded-full border border-[#FF812E]/40 bg-[#2A1D12] px-3 py-1 text-xs font-bold text-[#FDBA74]">
          ร่างเอกสารนโยบายสำหรับตรวจทางกฎหมายก่อนเปิดรับเงินจริง (Section 08)
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-[#F5F6F8]">
          ข้อตกลงผู้ซื้อ ผู้ขาย นโยบายคืนเงิน PDPA และแจ้งละเมิดลิขสิทธิ์
        </h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          ช่องทางติดต่อเหตุฉุกเฉิน: <b className="text-[#F5F6F8]">{controls.emergencyContact}</b>
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="pf-card space-y-2 rounded-2xl p-5 text-xs leading-relaxed text-[#D4DBE8]">
          <h2 className="text-sm font-bold text-[#FF812E]">1. ข้อตกลงผู้ซื้อและนโยบายคืนเงิน</h2>
          <p>• การซื้อเกมดิจิทัลบน Playforge ให้สิทธิ์ใช้งานตามแพลตฟอร์มที่ระบุไว้ชัดเจนบนหน้าเกม</p>
          <p>• สามารถยื่นคำขอคืนเงินได้ภายใน 14 วันผ่านหน้าคลังเกม หากไฟล์มีปัญหาหรือไม่สามารถเปิดเล่นได้ตามสเปกที่ระบุ</p>
          <p>• เมื่อการคืนเงินได้รับการอนุมัติ สิทธิ์การเข้าถึงเกมเว็บและลิงก์ดาวน์โหลดครั้งใหม่จะถูกระงับทันที</p>
        </section>

        <section className="pf-card space-y-2 rounded-2xl p-5 text-xs leading-relaxed text-[#D4DBE8]">
          <h2 className="text-sm font-bold text-[#FF812E]">2. ข้อตกลงผู้ขาย สิทธิ์ และการใช้ AI</h2>
          <p>• ผู้พัฒนาต้องรับรองสิทธิ์เชิงพาณิชย์ของภาพ เสียง เพลง โค้ด และเปิดเผยส่วนที่ใช้ AI อย่างโปร่งใส</p>
          <p>• ทุกเกมและทุกเวอร์ชันไฟล์ต้องผ่านการสแกนความปลอดภัยและการตรวจสอบจากผู้ดูแลก่อนเผยแพร่</p>
          <p>• การเปิดขายรับเงินจริงและรับโอนรายได้ต้องผ่านการยืนยันตัวตน (KYC) ตามเงื่อนไขผู้ให้บริการรับชำระเงิน</p>
        </section>

        <section className="pf-card space-y-2 rounded-2xl p-5 text-xs leading-relaxed text-[#D4DBE8] md:col-span-2">
          <h2 className="text-sm font-bold text-[#FF812E]">3. ข้อมูลส่วนบุคคล (PDPA) และความปลอดภัย</h2>
          <p>
            • Playforge แยกข้อมูลติดต่อส่วนตัวและข้อมูลบัญชีรับเงินของผู้พัฒนาออกจากหน้าร้านสาธารณะ
            • เกมที่เล่นบนเบราว์เซอร์ทำงานใน Sandbox แยกสิทธิ์ ไม่สามารถอ่านคุกกี้บัญชีผู้ใช้ได้
            • เอกสารฉบับนี้เป็นโครงร่างสำหรับให้ผู้เชี่ยวชาญด้านกฎหมาย ภาษี BOT และ ETDA ตรวจสอบก่อนเปิดรับเงินจริงใน Phase 2
          </p>
        </section>
      </div>

      <LegalReportForm games={games} />
    </div>
  );
}
