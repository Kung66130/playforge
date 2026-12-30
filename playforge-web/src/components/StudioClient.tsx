"use client";

import Link from "next/link";
import { uploadZip } from "@/lib/chunk-client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatBaht } from "@/lib/money";

interface SellerProfile {
  id: string;
  studio_name: string;
  slug: string;
  bio: string;
  contact_email: string;
  contact_phone: string;
  kyc_status?: string;
  status: string;
  review_note: string | null;
}

interface StudioBuild {
  id: string;
  version: string;
  platform: "windows" | "web";
  build_type: "demo" | "full";
  storage_zone: string;
  file_name: string;
  file_size_bytes: number;
  sha256_hash: string;
  scan_status: string;
  scan_detail: string | null;
  review_status: string;
  review_note: string | null;
  is_active: number;
  changelog: string;
  created_at: string;
}

interface StudioGame {
  id: string;
  game_code: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  price_satang: number;
  status: string;
  review_note: string | null;
  rights_declaration: string;
  ai_disclosure: string;
  platform_coverage_note: string;
  builds: StudioBuild[];
}

interface ReportData {
  summary: {
    grossSalesSatang: number;
    refundsSatang: number;
    platformShareSatang: number;
    pendingPayoutSatang: number;
    paidOutSatang: number;
  };
  entries: {
    id: string;
    order_no: string | null;
    game_title: string | null;
    entry_type: string;
    amount_satang: number;
    note: string;
    created_at: string;
  }[];
  payouts: {
    id: string;
    payout_no: string;
    net_payout_satang: number;
    status: string;
    provider_transfer_ref: string | null;
    created_at: string;
  }[];
}

export function StudioClient({freeOnly}: {freeOnly: boolean}) {
  const [authUser, setAuthUser] = useState<{ id: string; email: string; display_name: string; role: string } | null>(null);
  const [seller, setSeller] = useState<SellerProfile | null>(null);
  const [games, setGames] = useState<StudioGame[]>([]);
  const [report, setReport] = useState<ReportData | null>(null);
  const [tab, setTab] = useState<"games" | "builds" | "report">("games");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Seller Application Form
  const [studioName, setStudioName] = useState("");
  const [bio, setBio] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [payoutNote, setPayoutNote] = useState("");
  const [rightsStmt] = useState("ยืนยันว่าเป็นเจ้าของสิทธิ์หรือมีใบอนุญาตเผยแพร่ถูกต้อง");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const canSubmitSeller =
    studioName.trim().length >= 2 &&
    contactEmail.trim().length > 0 &&
    termsAccepted;

  // New Draft Game Form
  const [newTitle, setNewTitle] = useState("");
  const [newTagline, setNewTagline] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState("แอ็กชัน");
  const [newPrice, setNewPrice] = useState("149");
  const [showCreate, setShowCreate] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState<string | null>(null);
  const [newCover, setNewCover] = useState("");
  const [coverErr, setCoverErr] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState<string | null>(null);

  async function handleCoverFileChange(file: File | null) {
    setCoverErr(null);
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      setCoverErr("รองรับเฉพาะไฟล์รูปภาพ .png, .jpg หรือ .webp เท่านั้น");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCoverErr("ขนาดไฟล์รูปปกต้องไม่เกิน 5 MB");
      return;
    }
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
        el.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      if (img.naturalWidth < 320 || img.naturalHeight < 180) {
        setCoverErr("ความละเอียดรูปภาพต่ำเกินไป (แนะนำอย่างน้อย 320×180 พิกเซล)");
        return;
      }

      const maxW = 1280;
      const maxH = 720;
      const scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
      const targetW = Math.round(img.naturalWidth * scale);
      const targetH = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setCoverErr("เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ");
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      let dataUrl = canvas.toDataURL("image/webp", 0.82);
      if (!dataUrl.startsWith("data:image/webp")) {
        dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      }
      setNewCover(dataUrl);
      setCoverFileName(`${file.name} (${targetW}×${targetH})`);
    } catch {
      setCoverErr("ไฟล์รูปภาพเสียหายหรือไม่ถูกต้อง กรุณาเลือกไฟล์ใหม่");
    }
  }
  const [newCoverage, setNewCoverage] = useState("รองรับทั้ง Windows และเกมเว็บ");
  const [newUsedAi, setNewUsedAi] = useState(false);

  // Upload Build Form
  const [selectedGameId, setSelectedGameId] = useState("");
  const [buildVersion, setBuildVersion] = useState("1.0.0");
  const [buildPlatform, setBuildPlatform] = useState<"windows" | "web">("windows");
  const [buildType, setBuildType] = useState<"demo" | "full">("full");
  const [buildChangelog, setBuildChangelog] = useState("");
  const [buildRightsOk, setBuildRightsOk] = useState(true);
  const [buildFile, setBuildFile] = useState<File | null>(null);
  const [transfer,setTransfer]=useState<AbortController|null>(null);
  const [progress,setProgress]=useState("");

  // Report date range
  const [fromDate, setFromDate] = useState("2025-01-01");
  const [toDate, setToDate] = useState("2027-12-31");

  const loadAll = useCallback(async () => {
    setLoading(true);
    const meRes = await fetch("/api/auth/me");
    const meData = await meRes.json();
    setAuthUser(meData.user ?? null);
    setSeller(meData.seller ?? null);
    if (meData.user?.email) {
      setContactEmail((prev) => prev || meData.user.email);
    }

    if (meData.seller?.status === "approved") {
      const [gRes, rRes] = await Promise.all([
        fetch("/api/studio/games"),
        freeOnly ? null : fetch(`/api/studio/report?from=${fromDate}&to=${toDate}`),
      ]);
      if (gRes.ok) {
        const gData = await gRes.json();
        setGames(gData.games ?? []);
        if (gData.games?.length && !selectedGameId) {
          setSelectedGameId(gData.games[0].id);
        }
      }
      if (rRes?.ok) {
        setReport(await rRes.json());
      }
    }
    setLoading(false);
  }, [fromDate, toDate, selectedGameId, freeOnly]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me").then(async (meRes) => {
      if (!active) return;
      const meData = await meRes.json();
      setAuthUser(meData.user ?? null);
      setSeller(meData.seller ?? null);
      if (meData.user?.email) {
        setContactEmail((prev) => prev || meData.user.email);
      }
      if (meData.seller?.status === "approved") {
        const [gRes, rRes] = await Promise.all([
          fetch("/api/studio/games"),
          freeOnly ? null : fetch(`/api/studio/report?from=${fromDate}&to=${toDate}`),
        ]);
        if (!active) return;
        if (gRes.ok) {
          const gData = await gRes.json();
          setGames(gData.games ?? []);
          if (gData.games?.length) {
            setSelectedGameId((prev) => prev || gData.games[0].id);
          }
        }
        if (rRes?.ok) {
          setReport(await rRes.json());
        }
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fromDate, toDate, freeOnly]);

  async function handleApplySeller(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/sellers/apply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        studioName,
        bio,
        contactEmail,
        contactPhone,
        payoutAccountNote: payoutNote,
        rightsStatement: rightsStmt,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error || "ส่งคำขอเปิดร้านไม่สำเร็จ" });
    } else {
      setMsg({ type: "ok", text: "เปิดร้านผู้พัฒนาเรียบร้อยแล้ว สามารถสร้างเกมและอัปโหลดไฟล์ได้ทันที" });
      loadAll();
    }
  }

  async function handleCreateGame(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/studio/games", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        tagline: newTagline,
        description: newDesc,
        category: newCategory,
        priceBaht: freeOnly ? 0 : Number(newPrice),
        coverImageUrl: newCover,
        platformCoverageNote: newCoverage,
        aiDisclosure: newUsedAi
          ? "มีการใช้ AI ในการสร้างชิ้นงานบางส่วนของเกม"
          : "ไม่ได้ใช้ AI ในชิ้นงานหลัก",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error || "สร้างร่างเกมไม่สำเร็จ" });
    } else {
      setMsg({
        type: "ok",
        text: `บันทึกร่างเกม "${data.game.title}" เรียบร้อยแล้ว — ขั้นตอนถัดไป: อัปโหลดไฟล์เกม (Windows .zip หรือ Web)`,
      });
      setNewTitle("");
      setNewTagline("");
      setNewDesc("");
      setNewCover("");
      setCoverFileName(null);
      if (data.game?.id) {
        setSelectedGameId(data.game.id);
      }
      setTab("builds");
      loadAll();
    }
  }

  async function handleSubmitGameForReview(gameId: string) {
    setMsg(null);
    const res = await fetch(`/api/studio/games/${gameId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "submit" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error || "ส่งตรวจไม่สำเร็จ" });
    } else {
      setMsg({ type: "ok", text: "ส่งเกมเข้าคิวตรวจผู้ดูแลระบบแล้ว" });
      loadAll();
    }
  }

  async function handleDeleteDraft(game: StudioGame) {
    if (deletingDraft || transfer) return;
    if (!window.confirm(`ลบฉบับร่าง “${game.title}” หรือไม่? การลบนี้ย้อนกลับไม่ได้`)) return;
    setDeletingDraft(game.id);
    try {
      const response = await fetch(`/api/studio/games/${encodeURIComponent(game.id)}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "ลบฉบับร่างไม่สำเร็จ");
      }
      setGames((current) => current.filter((item) => item.id !== game.id));
      if (selectedGameId === game.id) {
        setSelectedGameId(games.find((item) => item.id !== game.id)?.id ?? "");
      }
      setMsg({ type: "ok", text: "ลบฉบับร่างแล้ว" });
    } catch (error) {
      setMsg({ type: "err", text: error instanceof Error ? error.message : "ลบฉบับร่างไม่สำเร็จ" });
    } finally {
      setDeletingDraft(null);
    }
  }

  async function handleUploadBuild(e: FormEvent) {
    e.preventDefault();
    if (!selectedGameId) return;
    setMsg(null);

    let res: Response;
    if (transfer) return;
    if (!buildFile || buildFile.size === 0) {
      setMsg({ type: "err", text: "กรุณาแนบไฟล์เกมก่อนอัปโหลด" });
      return;
    }
    if(buildPlatform==="windows" && buildFile.size>8*1024*1024){
      const control=new AbortController();
      setTransfer(control);
      try {
        res=await uploadZip(selectedGameId,buildFile,{version:buildVersion,buildType,changelog:buildChangelog,rightsConfirmed:buildRightsOk},setProgress,control.signal);
      } catch(error) {
        setMsg({type:"err",text:control.signal.aborted?"พักแล้ว กดอัปโหลดด้วยไฟล์และรายละเอียดเดิมเพื่อส่งต่อ":error instanceof Error?error.message:"อัปโหลดไม่สำเร็จ"});
        return;
      } finally {setTransfer(null);setProgress("");}
    } else {
      const fd = new FormData();
      fd.append("version", buildVersion);
      fd.append("platform", buildPlatform);
      fd.append("buildType", buildType);
      fd.append("changelog", buildChangelog);
      fd.append("rightsConfirmed", String(buildRightsOk));
      fd.append("file", buildFile);
      res = await fetch(`/api/games/${selectedGameId}/builds`, {
        method: "POST",
        body: fd,
      });
    }

    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error || "อัปโหลดบิลด์ไม่สำเร็จ" });
    } else {
      setMsg({
        type: ["pending","clean"].includes(data.build.scan_status) ? "ok" : "err",
        text: `อัปโหลด v${data.build.version} เข้าพื้นที่กักกัน (Quarantine) แล้ว • ผลสแกน: ${data.build.scan_status} • สถานะตรวจ: ${data.build.review_status}`,
      });
      setBuildFile(null);
      setBuildChangelog("");
      loadAll();
    }
  }

  async function handleRollback(gameId: string, targetBuildId: string, version: string) {
    setMsg(null);
    const res = await fetch(`/api/games/${gameId}/builds`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        targetBuildId,
        reason: `ผู้พัฒนาย้อนรุ่นกลับไปใช้ v${version} ที่เคยผ่านการตรวจสอบแล้ว`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error || "ย้อนรุ่นไม่สำเร็จ" });
    } else {
      setMsg({ type: "ok", text: `ย้อนรุ่นหลักกลับไปยัง v${version} เรียบร้อยแล้ว` });
      loadAll();
    }
  }

  if (loading) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดพอร์ทัลผู้พัฒนา...</div>;
  }

  if (!authUser) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">Playforge Studio สำหรับนักพัฒนาเกม</h1>
        <p className="mt-2 text-sm text-[#A6B0C3]">
          เข้าสู่ระบบเพื่อสมัครเปิดร้านผู้พัฒนา สร้างหน้าเกม อัปโหลดบิลด์ และติดตามรายงานยอดขาย
        </p>
        <Link href="/auth" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เข้าสู่ระบบ / ทดลองบัญชีผู้ขาย
        </Link>
      </div>
    );
  }

  // Not yet approved seller -> Show application & approval status tracker
  if (!seller || seller.status !== "approved") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="pf-card rounded-2xl p-6">
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">สมัครเปิดร้านผู้พัฒนาบน Playforge</h1>
          <p className="mt-1 text-xs text-[#A6B0C3]">
            ผู้ขายทุกคนต้องยื่นข้อมูลร้าน ช่องทางติดต่อ และคำรับรองสิทธิ์การเผยแพร่ เพื่อรอผู้ดูแลอนุมัติก่อนจึงจะสร้างเกมได้
          </p>

          {seller && (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/40 p-4 text-xs">
              <div className="font-bold text-amber-200">
                สถานะคำขอร้าน &quot;{seller.studio_name}&quot;:{" "}
                <span className="uppercase">{seller.status}</span>
              </div>
              {seller.review_note && (
                <p className="mt-1 text-amber-100">เหตุผลจากผู้ดูแล: {seller.review_note}</p>
              )}
              {seller.status === "pending" && (
                <p className="mt-1 text-[#D4DBE8]">
                  คำขอของคุณอยู่ในคิวรอตรวจ (บัญชีทั่วไปไม่สามารถอนุมัติร้านตนเองได้ — ต้องอนุมัติจากบัญชี Admin ที่หน้า /admin)
                </p>
              )}
            </div>
          )}

          {(!seller || seller.status === "rejected") && (
            <form onSubmit={handleApplySeller} className="mt-5 space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#A6B0C3]">ชื่อร้าน / สตูดิโอ *</label>
                <input
                  required
                  minLength={2}
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="เช่น อินดี้ไทยเกมส์ สตูดิโอ"
                  className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-[#F5F6F8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#A6B0C3]">แนะนำสตูดิโอ</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl border border-[#2E3442] bg-[#111318] p-3 text-[#F5F6F8]"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#A6B0C3]">อีเมลติดต่อ *</label>
                  <input
                    required
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-[#F5F6F8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#A6B0C3]">เบอร์โทรติดต่อ</label>
                  <input
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="08x-xxx-xxxx"
                    className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-[#F5F6F8]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#A6B0C3]">หมายเหตุช่องทางรับเงิน (ยังไม่บังคับ — ปัจจุบันเปิดเฉพาะเกมฟรี)</label>
                <input
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  placeholder="ขณะนี้ Playforge เปิดให้เผยแพร่เฉพาะเกมฟรี ยังไม่มีการคิดเงินหรือเก็บข้อมูลบัญชี/KYC"
                  className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-[#F5F6F8]"
                />
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#2E3442] bg-[#111318]/70 p-3.5 text-xs text-[#D4DBE8]">
                <input
                  type="checkbox"
                  required
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#FF812E]"
                />
                <span>
                  ข้าพเจ้าได้อ่านและยอมรับ{" "}
                  <button
                    type="button"
                    onClick={() => setTermsModalOpen(true)}
                    className="font-semibold text-[#FF812E] underline hover:text-[#FFA463]"
                  >
                    ข้อตกลงผู้พัฒนาและนโยบายลิขสิทธิ์ Playforge
                  </button>{" "}
                  และยืนยันว่าเกมที่นำมาเผยแพร่เป็นผลงานที่มีสิทธิ์ถูกต้อง ไม่ละเมิดลิขสิทธิ์ของผู้อื่น *
                </span>
              </label>
              <button
                type="submit"
                disabled={!canSubmitSeller}
                className="pf-btn-primary w-full rounded-xl px-5 py-3 text-sm transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
              >
                ส่งคำขอเปิดร้านผู้พัฒนา
              </button>
            </form>
          )}

          {termsModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="seller-terms-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setTermsModalOpen(false)}
            >
              <div
                className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#2E3442] bg-[#181C24] p-7 text-sm text-[#D4DBE8] shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4 border-b border-[#2E3442] pb-4">
                  <h3 id="seller-terms-title" className="text-xl font-bold text-[#F5F6F8]">
                    ข้อตกลงผู้พัฒนาและนโยบายลิขสิทธิ์ Playforge
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTermsModalOpen(false)}
                    className="rounded-lg border border-[#2E3442] px-3 py-1.5 text-xs text-[#A6B0C3] hover:border-[#FF812E] hover:text-[#F5F6F8]"
                  >
                    ปิด
                  </button>
                </div>

                <div className="mt-5 space-y-4 text-sm leading-relaxed">
                  <p className="rounded-xl border border-[#2E3442] bg-[#111318] p-3 text-[#A6B0C3]">
                    ข้อตกลงฉบับนี้ใช้บังคับระหว่างผู้พัฒนา/สตูดิโอ (&ldquo;ผู้พัฒนา&rdquo;) กับแพลตฟอร์ม Playforge (&ldquo;แพลตฟอร์ม&rdquo;) เพื่อกำหนดเงื่อนไขการเผยแพร่เกม ไฟล์บิลด์ และสื่อประกอบบน Playforge
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">1. ลิขสิทธิ์และทรัพย์สินทางปัญญา:</strong>{" "}
                    ผู้พัฒนารับรองว่าเป็นเจ้าของลิขสิทธิ์แต่เพียงผู้เดียว หรือได้รับใบอนุญาตเป็นลายลักษณ์อักษรอย่างถูกต้องสำหรับซอร์สโค้ด ไฟล์บิลด์ ภาพ เสียง ดนตรี ฟอนต์ ปลั๊กอิน และทรัพย์สินของบุคคลที่สาม (รวมถึงโอเพนซอร์สและสื่อที่สร้างด้วย AI หากมี) ห้ามนำผลงานของผู้อื่นมาแอบอ้าง ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาต
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">2. สิทธิ์ที่ผู้พัฒนามอบให้แก่ Playforge:</strong>{" "}
                    ผู้พัฒนายังคงเป็นเจ้าของลิขสิทธิ์ในเกมของตนทุกประการ โดยอนุญาตให้ Playforge มีสิทธิ์แบบไม่ผูกขาด (Non-exclusive) ในการโฮสต์ เก็บสำรอง ตรวจสอบความปลอดภัย เผยแพร่ไฟล์บิลด์ให้ผู้เล่น และแสดงภาพปก ภาพตัวอย่าง หรือรายละเอียดเกมเพื่อการโปรโมตบนแพลตฟอร์มจนกว่าเกมจะถูกถอดออก
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">3. ความปลอดภัยของไฟล์และกระบวนการตรวจสอบ:</strong>{" "}
                    ห้ามแนบมัลแวร์ ไวรัส โทรจัน สปายแวร์ โปรแกรมขุดเหรียญคริปโต หรือโค้ดดักเก็บข้อมูลโดยไม่ได้รับความยินยอมจากผู้เล่น ไฟล์ทุกเวอร์ชันต้องผ่านระบบกักกัน (Quarantine), การตรวจแฮช SHA-256, การสแกนไวรัส และการอนุมัติจากผู้ดูแลระบบก่อนเปิดให้ผู้เล่นเข้าถึง
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">4. มาตรฐานเนื้อหาและข้อห้าม:</strong>{" "}
                    ห้ามเผยแพร่เกมที่มีเนื้อหาผิดกฎหมาย การพนันผิดกฎหมาย การฉ้อโกง เนื้อหาลามกอนาจารที่ผิดกฎหมาย การละเมิดเด็กและเยาวชน หรือการยุยงให้เกิดความรุนแรง ผู้พัฒนาต้องระบุคำเตือนเนื้อหาและช่วงอายุให้ตรงตามความเป็นจริง
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">5. โหมดเกมฟรีในปัจจุบันและเงื่อนไขในอนาคต:</strong>{" "}
                    ขณะนี้ Playforge เปิดให้บริการในโหมดเกมฟรี (Free-Only Mode) ยังไม่มีการเรียกเก็บเงินจากผู้เล่นหรือการโอนรายได้/ยืนยันตัวตน KYC หากในอนาคตแพลตฟอร์มเปิดระบบจำหน่ายเกมแบบมีค่าใช้จ่าย ผู้พัฒนาจะต้องยอมรับข้อตกลงทางการเงินและผ่านการยืนยันตัวตนเพิ่มเติมก่อนเปิดขาย
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">6. การคุ้มครองข้อมูลส่วนบุคคล (PDPA):</strong>{" "}
                    หากเกมมีการเก็บข้อมูลผู้เล่นหรือเชื่อมต่อเซิร์ฟเวอร์ภายนอก ผู้พัฒนาต้องปฏิบัติตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) และห้ามนำข้อมูลผู้เล่นไปจำหน่ายหรือใช้ผิดวัตถุประสงค์
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">7. การแจ้งละเมิดลิขสิทธิ์และการระงับเกม (Notice &amp; Takedown):</strong>{" "}
                    หากมีการร้องเรียนเรื่องลิขสิทธิ์ พบไฟล์อันตราย หรือพบการละเมิดข้อตกลงนี้ Playforge ขอสงวนสิทธิ์ในการปิดกั้นการดาวน์โหลด ถอดเกม หรือระงับบัญชีผู้พัฒนาได้ทันทีโดยไม่ต้องแจ้งล่วงหน้า และผู้พัฒนาสามารถยื่นคำโต้แย้งพร้อมหลักฐานแสดงสิทธิ์ได้ผ่านช่องทางติดต่อของแพลตฟอร์ม
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">8. ความรับผิดชอบและการชดใช้ความเสียหาย:</strong>{" "}
                    ผู้พัฒนาเป็นผู้รับผิดชอบแต่เพียงผู้เดียวต่อความเสียหาย ข้อเรียกร้อง หรือการดำเนินคดีที่เกิดจากการละเมิดลิขสิทธิ์ เนื้อหาผิดกฎหมาย หรือความเสียหายจากไฟล์เกมที่ผู้พัฒนาอัปโหลด และตกลงจะปกป้องและชดใช้ความเสียหายแก่ Playforge จากข้อเรียกร้องของบุคคลที่สามดังกล่าว
                  </p>
                  <p>
                    <strong className="text-[#F5F6F8]">9. กฎหมายที่ใช้บังคับ:</strong>{" "}
                    ข้อตกลงนี้อยู่ภายใต้บังคับและตีความตามกฎหมายแห่งราชอาณาจักรไทย รวมถึง พ.ร.บ. ลิขสิทธิ์, พ.ร.บ. ว่าด้วยการกระทำความผิดเกี่ยวกับคอมพิวเตอร์ และ พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล
                  </p>
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setTermsModalOpen(false)}
                    className="pf-btn-primary rounded-xl px-5 py-2 text-xs font-semibold"
                  >
                    รับทราบและปิดหน้าต่าง
                  </button>
                </div>
              </div>
            </div>
          )}

          {msg && (
            <p className={`mt-4 text-xs ${msg.type === "ok" ? "text-emerald-400" : "text-rose-400"}`}>
              {msg.text}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="pf-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
              ร้านผู้พัฒนาอนุมัติแล้ว
            </span>
            {!freeOnly && <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                seller.kyc_status === "verified"
                  ? "bg-sky-500/20 text-sky-300"
                  : "bg-amber-500/20 text-amber-200"
              }`}
            >
              KYC: {seller.kyc_status}
            </span>}
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold text-[#F5F6F8]">{seller.studio_name}</h1>
          <p className="text-xs text-[#A6B0C3]">{seller.bio}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "games", label: `เกมของร้าน (${games.length})` },
            { id: "builds", label: "อัปโหลดบิลด์ & ย้อนรุ่น" },
            ...(!freeOnly ? [{ id: "report", label: "รายงานยอดขาย & รอบจ่าย" }] : []),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as "games" | "builds" | "report")}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                tab === t.id
                  ? "bg-[#FF812E] text-[#111318]"
                  : "border border-[#2E3442] bg-[#161920] text-[#D4DBE8]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 text-xs ${
            msg.type === "ok"
              ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
              : "border-rose-500/40 bg-rose-950/50 text-rose-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* TAB 1: MY GAMES */}
      {tab === "games" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {showCreate && <form onSubmit={handleCreateGame} className="pf-card space-y-3 rounded-2xl p-5 text-xs lg:order-last lg:col-span-5">
            <h2 className="text-base font-extrabold text-[#F5F6F8]">สร้างร่างเกมใหม่</h2>
            <p className="text-[#A6B0C3]">เกมใหม่จะถูกบันทึกเป็น &quot;ฉบับร่าง&quot; และยังไม่แสดงบนหน้าร้านจนกว่าผู้ดูแลจะอนุมัติ</p>

            <div>
              <label className="mb-1 block text-[#A6B0C3]">ชื่อเกม *</label>
              <input
                required
                minLength={2}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="เช่น ดาบเพลิงแห่งสยาม"
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">คำโปรยสั้นๆ</label>
              <input
                value={newTagline}
                onChange={(e) => setNewTagline(e.target.value)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">รายละเอียดเกม *</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] p-2.5 text-sm text-[#F5F6F8]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[#A6B0C3]">หมวดหมู่</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-[#F5F6F8]"
                >
                  <option value="แอ็กชัน">แอ็กชัน</option>
                  <option value="ผจญภัย">ผจญภัย</option>
                  <option value="อาร์เคด">อาร์เคด</option>
                  <option value="วางแผนกลยุทธ์">วางแผนกลยุทธ์</option>
                  <option value="จำลองสถานการณ์">จำลองสถานการณ์</option>
                </select>
              </div>
              {!freeOnly && <div>
                <label className="mb-1 block text-[#A6B0C3]">ราคา (บาท)</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-[#F5F6F8]"
                />
              </div>}
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">ภาพปกตัวอย่าง</label>
              <div className="space-y-2">
                <label className="block text-[#A6B0C3]">
                  ภาพปกเกม * (อัปโหลด .png / .jpg / .webp ไม่เกิน 5 MB แนะนำ 1280×720)
                </label>
                <div className="overflow-hidden rounded-xl border border-[#2E3442] bg-[#111318]">
                  {newCover ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={newCover}
                        alt="ตัวอย่างภาพปกเกม"
                        className="aspect-video w-full object-cover"
                      />
                    </>
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center text-xs text-[#8C96AA]">
                      ยังไม่ได้เลือกภาพปกเกม (บังคับอัปโหลดก่อนบันทึกร่าง)
                    </div>
                  )}
                </div>
                <input
                  type="file"
                  required={!newCover}
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleCoverFileChange(e.target.files?.[0] ?? null)}
                  className="block w-full cursor-pointer rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#D4DBE8] file:mr-3 file:rounded-md file:border-0 file:bg-[#20242C] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#FF812E] hover:file:bg-[#2D3340]"
                />
                {coverFileName && (
                  <p className="text-[11px] text-emerald-400">ใช้ภาพที่อัปโหลด: {coverFileName}</p>
                )}
                {coverErr && <p className="text-[11px] text-rose-400">{coverErr}</p>}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">แพลตฟอร์มที่รองรับ</label>
              <select
                value={newCoverage}
                onChange={(e) => setNewCoverage(e.target.value)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-[#F5F6F8]"
              >
                <option value="รองรับทั้ง Windows และเกมเว็บ">รองรับทั้ง Windows และเกมเว็บ</option>
                <option value="รองรับ Windows (ดาวน์โหลด)">รองรับ Windows (ดาวน์โหลด)</option>
                <option value="รองรับเกมเว็บ (เล่นบนเบราว์เซอร์)">รองรับเกมเว็บ (เล่นบนเบราว์เซอร์)</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2.5 text-xs text-[#D4DBE8]">
              <input
                type="checkbox"
                checked={newUsedAi}
                onChange={(e) => setNewUsedAi(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#FF812E]"
              />
              <span>เกมนี้มีการใช้ AI ในการสร้างชิ้นงานบางส่วน (เช่น ภาพ เสียง หรือเนื้อเรื่อง)</span>
            </label>
            <button
              type="submit"
              disabled={!newTitle.trim() || !newCover}
              className="pf-btn-primary w-full rounded-xl px-4 py-2.5 text-xs transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
            >
              บันทึกร่างเกม
            </button>
          </form>}

          <div className={`space-y-4 ${showCreate ? "lg:col-span-7" : "lg:col-span-12"}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-[#F5F6F8]">รายการเกมของร้านคุณ</h2>
              <button type="button" aria-expanded={showCreate} onClick={() => setShowCreate(!showCreate)} className="pf-btn-primary rounded-lg px-4 py-2 text-xs">
                {showCreate ? "ปิดฟอร์มสร้างเกม" : "สร้างเกมใหม่"}
              </button>
            </div>
            {games.length === 0 && <p className="text-sm text-[#A6B0C3]">ร้านของคุณยังไม่มีเกม</p>}
            {games.map((g) => {
              const editable = g.status === "draft" || g.status === "revision_requested";
              const clean = g.builds.some(b => b.scan_status === "clean" && ["pending", "approved"].includes(b.review_status));
              const scanning = g.builds.some(b => b.scan_status === "pending" && b.review_status === "pending");
              const labels: Record<string, string> = { draft: "ฉบับร่าง", revision_requested: "ต้องแก้ไข", pending_review: "รอตรวจ", published: "เผยแพร่แล้ว", suspended: "ระงับเผยแพร่" };
              return (
              <div key={g.id} className="pf-card space-y-3 rounded-2xl p-5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[#A6B0C3]">#{g.game_code}</span>
                      <span className="rounded bg-[#161920] px-2 py-0.5 font-bold uppercase text-[#FF812E]">
                        {labels[g.status] ?? g.status}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-[#F5F6F8]">{g.title}</h3>
                    <p className="text-[#A6B0C3]">{g.category}{!freeOnly && ` • ${formatBaht(g.price_satang)}`} • ไฟล์เกม {g.builds.length} รุ่น</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {g.status === "draft" && (
                      <button type="button" disabled={!!deletingDraft || !!transfer}
                        onClick={() => handleDeleteDraft(g)}
                        className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-semibold text-rose-200 disabled:opacity-50">
                        {deletingDraft === g.id ? "กำลังลบ…" : "ลบฉบับร่าง"}
                      </button>
                    )}
                    <Link
                      href={`/games/${g.slug}`}
                      className="rounded-lg border border-[#353D4F] bg-[#161920] px-3 py-1.5 font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
                    >
                      ดูตัวอย่างหน้าเกม
                    </Link>
                    {editable && !clean && scanning && <span className="px-3 py-1.5 text-amber-200">รอสแกนไฟล์เกม</span>}
                    {editable && !clean && !scanning && (
                      <button type="button" onClick={() => { setSelectedGameId(g.id); setTab("builds"); }} className="pf-btn-primary rounded-lg px-3 py-1.5">
                        อัปโหลดไฟล์เกม
                      </button>
                    )}
                    {editable && clean && (
                      <button
                        type="button"
                        onClick={() => handleSubmitGameForReview(g.id)}
                        className="pf-btn-primary rounded-lg px-3 py-1.5"
                      >
                        ส่งตรวจเพื่อเผยแพร่
                      </button>
                    )}
                  </div>
                </div>

                {g.review_note && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-amber-200">
                    <strong>ความเห็นผู้ดูแล:</strong> {g.review_note}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: BUILDS UPLOAD & ROLLBACK */}
      {tab === "builds" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleUploadBuild} className="pf-card space-y-3 rounded-2xl p-5 text-xs lg:col-span-5">
            <h2 className="text-base font-extrabold text-[#F5F6F8]">อัปโหลดบิลด์รุ่นใหม่ (เข้าสู่ Quarantine)</h2>
            <p className="text-[#A6B0C3]">
              ไฟล์ใหม่จะถูกแยกเก็บในพื้นที่รอตรวจพร้อมคำนวณ SHA-256 และสแกนมัลแวร์ ไม่ทับรุ่นที่ผู้เล่นใช้อยู่จนกว่าแอดมินจะอนุมัติ
            </p>

            <div>
              <label className="mb-1 block text-[#A6B0C3]">เลือกเกม *</label>
              <select
                value={selectedGameId}
                onChange={(e) => setSelectedGameId(e.target.value)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-[#F5F6F8]"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>#{g.game_code} {g.title}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[#A6B0C3]">เวอร์ชัน *</label>
                <input
                  required
                  value={buildVersion}
                  onChange={(e) => setBuildVersion(e.target.value)}
                  placeholder="1.2.1"
                  className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-2.5 py-2 text-[#F5F6F8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#A6B0C3]">แพลตฟอร์ม</label>
                <select
                  value={buildPlatform}
                  onChange={(e) => setBuildPlatform(e.target.value as "windows" | "web")}
                  className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-2 py-2 text-[#F5F6F8]"
                >
                  <option value="windows">Windows (.zip)</option>
                  <option value="web">Web (.html/.zip)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[#A6B0C3]">ประเภท</label>
                <select
                  value={buildType}
                  onChange={(e) => setBuildType(e.target.value as "demo" | "full")}
                  className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-2 py-2 text-[#F5F6F8]"
                >
                  <option value="full">เกมเต็ม (Full)</option>
                  <option value="demo">เดโม (Demo)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="studio-build-file" className="mb-1 block text-[#A6B0C3]">ไฟล์เกม {buildPlatform === "windows" ? "(.zip)" : "(.html หรือ .zip)"} *</label>
              <input
                id="studio-build-file"
                type="file"
                required
                accept={buildPlatform === "windows" ? ".zip" : ".html,.htm,.zip"}
                disabled={!!transfer}
                onChange={(e) => setBuildFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] p-2 text-[#F5F6F8]"
              />
            </div>


            <div>
              <label className="mb-1 block text-[#A6B0C3]">บันทึกการเปลี่ยนแปลง (Changelog)</label>
              <textarea
                rows={2}
                value={buildChangelog}
                onChange={(e) => setBuildChangelog(e.target.value)}
                placeholder="เช่น แก้บั๊กและเพิ่มฉากใหม่"
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] p-2 text-[#F5F6F8]"
              />
            </div>

            <label className="flex items-center gap-2 text-[#D4DBE8]">
              <input
                type="checkbox"
                checked={buildRightsOk}
                onChange={(e) => setBuildRightsOk(e.target.checked)}
                className="h-4 w-4 accent-[#FF812E]"
              />
              ยืนยันสิทธิ์การเผยแพร่และความปลอดภัยของบิลด์เวอร์ชันนี้
            </label>

            <p className="text-xs text-[#A6B0C3]">Windows ZIP สูงสุด 10 GiB · เว็บสูงสุด 50 MiB หากหลุดให้เลือกไฟล์และรายละเอียดเดิมเพื่อส่งต่อภายใน 6 วัน</p>
            {transfer && <div role="status" className="flex justify-between gap-2"><span>{progress}</span><button type="button" onClick={()=>transfer.abort()}>พักการส่ง</button></div>}
            <button type="submit" disabled={!!transfer} className="pf-btn-primary w-full rounded-xl px-4 py-2.5 text-xs">
              อัปโหลดเข้าสู่พื้นที่ Quarantine
            </button>
          </form>

          <div className="space-y-4 lg:col-span-7">
            <h2 className="text-base font-extrabold text-[#F5F6F8]">ประวัติรุ่นและการย้อนรุ่น (Rollback)</h2>
            {games.map((g) => (
              <div key={g.id} className="pf-card space-y-3 rounded-2xl p-5 text-xs">
                <div className="font-bold text-[#F5F6F8]">#{g.game_code} {g.title}</div>
                {g.builds.length === 0 ? (
                  <p className="text-[#7D879B]">ยังไม่มีบิลด์</p>
                ) : (
                  <div className="space-y-2">
                    {g.builds.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2E3442] bg-[#161920] p-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#F5F6F8]">
                            <span>{b.platform}/{b.build_type} v{b.version}</span>
                            {b.is_active === 1 && (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                ACTIVE
                              </span>
                            )}
                            <span className="rounded bg-[#20242C] px-1.5 py-0.5 text-[10px] text-[#A6B0C3]">
                              zone:{b.storage_zone}
                            </span>
                            <span className="rounded bg-[#20242C] px-1.5 py-0.5 text-[10px] text-[#FFB27A]">
                              scan:{b.scan_status}
                            </span>
                            <span className="rounded bg-[#20242C] px-1.5 py-0.5 text-[10px] text-[#60A5FA]">
                              review:{b.review_status}
                            </span>
                          </div>
                          <p className="text-[#A6B0C3]">{b.changelog || b.file_name}</p>
                          {b.review_note && <p className="text-amber-300">หมายเหตุ: {b.review_note}</p>}
                        </div>

                        {b.review_status === "approved" && b.storage_zone === "published" && b.is_active === 0 && (
                          <button
                            type="button"
                            onClick={() => handleRollback(g.id, b.id, b.version)}
                            className="rounded-lg border border-[#FF812E] px-3 py-1.5 font-semibold text-[#FF812E] hover:bg-[#FF812E] hover:text-[#111318]"
                          >
                            ย้อนกลับมาใช้รุ่นนี้
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SELLER REPORT */}
      {!freeOnly && tab === "report" && report && (
        <div className="space-y-5">
          <div className="pf-card flex flex-wrap items-end gap-3 rounded-2xl p-4 text-xs">
            <div>
              <label className="mb-1 block text-[#A6B0C3]">ตั้งแต่วันที่</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-1.5 text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">ถึงวันที่</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-1.5 text-[#F5F6F8]"
              />
            </div>
            <p className="text-[#7D879B]">ข้อมูลนี้แยกสิทธิ์เฉพาะร้านของคุณเท่านั้น ร้านอื่นไม่สามารถเปิดดูได้</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "ยอดขายรวม", val: report.summary.grossSalesSatang, cls: "text-[#F5F6F8]" },
              { label: "ยอดคืนเงิน", val: report.summary.refundsSatang, cls: "text-rose-400" },
              { label: "ส่วนแบ่งแพลตฟอร์ม (15% จำลอง)", val: report.summary.platformShareSatang, cls: "text-amber-300" },
              { label: "ยอดรอรับ (Pending Payout)", val: report.summary.pendingPayoutSatang, cls: "text-[#FF812E]" },
              { label: "ยอดที่จัดรอบจ่ายแล้ว", val: report.summary.paidOutSatang, cls: "text-emerald-400" },
            ].map((k) => (
              <div key={k.label} className="pf-card rounded-xl p-4">
                <div className="text-[11px] text-[#A6B0C3]">{k.label}</div>
                <div className={`mt-1 text-xl font-extrabold ${k.cls}`}>{formatBaht(k.val, { alwaysDecimals: true })}</div>
              </div>
            ))}
          </div>

          <div className="pf-card overflow-x-auto rounded-2xl p-5">
            <h3 className="mb-3 text-sm font-bold text-[#F5F6F8]">รายการบัญชีแยกตามธุรกรรม (หน่วยสตางค์)</h3>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2E3442] text-[#A6B0C3]">
                <tr>
                  <th className="py-2 pr-3">วันที่</th>
                  <th className="py-2 pr-3">เลขคำสั่งซื้อ</th>
                  <th className="py-2 pr-3">ประเภท</th>
                  <th className="py-2 pr-3">หมายเหตุ</th>
                  <th className="py-2 text-right">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A36]">
                {report.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 pr-3 text-[#A6B0C3]">{new Date(e.created_at).toLocaleDateString("th-TH")}</td>
                    <td className="py-2 pr-3 font-mono text-[#F5F6F8]">{e.order_no ?? "-"}</td>
                    <td className="py-2 pr-3 text-[#D4DBE8]">{e.entry_type}</td>
                    <td className="py-2 pr-3 text-[#A6B0C3]">{e.note}</td>
                    <td className={`py-2 text-right font-mono font-bold ${e.amount_satang >= 0 ? "text-emerald-300" : "text-rose-400"}`}>
                      {formatBaht(e.amount_satang, { alwaysDecimals: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
