import Link from "next/link";
import { PlayforgeLogo } from "./BrandLogo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-[#2E3442] bg-[#0D0F14] text-sm text-[#A6B0C3]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-3">
        <div>
          <PlayforgeLogo />
          <p className="mt-3 text-xs leading-relaxed text-[#A6B0C3]">
            Playforge คือแพลตฟอร์มร้านเกมดิจิทัลสำหรับผู้เล่นและนักพัฒนาไทย
            รองรับทั้งเกม Windows แบบดาวน์โหลดและเกมที่เล่นได้ทันทีในเบราว์เซอร์
            ทุกเวอร์ชันผ่านการตรวจสอบสิทธิ์และความปลอดภัยก่อนเผยแพร่
          </p>
        </div>

        <div>
          <h2 className="font-bold text-[#F5F6F8]">เส้นทางหลักในระบบ</h2>
          <ul className="mt-2 space-y-1.5 text-xs">
            <li><Link href="/games" className="hover:text-[#FF812E]">ค้นหาและกรองแค็ตตาล็อกเกม</Link></li>
            <li><Link href="/redeem" className="hover:text-[#FF812E]">แลกรหัส Game Key</Link></li>
            <li><Link href="/library" className="hover:text-[#FF812E]">คลังเกมและประวัติคำสั่งซื้อ</Link></li>
            <li><Link href="/studio" className="hover:text-[#FF812E]">พอร์ทัลผู้พัฒนา (Studio)</Link></li>
            <li><Link href="/admin" className="hover:text-[#FF812E]">ศูนย์ผู้ดูแลระบบ (Admin Queue)</Link></li>
            <li><Link href="/admin/calculator" className="hover:text-[#FF812E]">เครื่องคำนวณรายได้และจุดคุ้มทุน</Link></li>
            <li><Link href="/legal" className="hover:text-[#FF812E]">ข้อตกลง นโยบายคืนเงิน PDPA & แจ้งละเมิดลิขสิทธิ์</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="font-bold text-[#F5F6F8]">สถานะความปลอดภัยและนโยบาย</h2>
          <ul className="mt-2 space-y-1.5 text-xs">
            <li>• โหมดปัจจุบัน: <span className="font-semibold text-[#FF812E]">Phase 1 Local Mock</span> (ไม่ตัดเงินจริง)</li>
            <li>• เกมเว็บรันใน Sandbox แยกสิทธิ์ อ่านคุกกี้ร้านไม่ได้</li>
            <li>• ไฟล์ Windows ออกลิงก์อายุสั้นพร้อมค่าตรวจสอบ SHA-256</li>
            <li>• คืนเงินได้ภายใน 14 วันตามเงื่อนไขและระงับสิทธิ์อัตโนมัติ</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[#1E222C] px-4 py-4 text-center text-xs text-[#7D879B]">
        © 2026 Playforge (Phase 1 Prototype — ข้อมูลตัวอย่างทั้งหมดระบุว่าเป็นข้อมูลจำลอง)
      </div>
    </footer>
  );
}
