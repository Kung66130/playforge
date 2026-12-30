import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { APP_CONFIG } from "./config";
import { getRawDb, nowIso } from "./db";
import { buildPlayableHtmlGame } from "./minigames";
import { computeOrderSplit } from "./money";
import { createSimpleZipBuffer, saveSeededPublishedFile } from "./storage";

function hashSeedPassword(password: string): string {
  const salt = crypto.createHash("sha256").update(`playforge-seed:${password}`).digest("hex").slice(0, 32);
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

import { postgres } from "./postgres";

export function getDb() {
  if (process.env.DATABASE_URL) return postgres;
  if (APP_CONFIG.mode === "live") throw new Error("DATABASE_URL required in live mode");
  const db = getRawDb();
  if (!globalThis.__playforgeSeeded) {
    ensureSeedData(db);
    globalThis.__playforgeSeeded = true;
  }
  return db;
}

export function ensureSeedData(db: DatabaseSync): void {
  const existing = db.prepare(`SELECT COUNT(*) as cnt FROM profiles`).get() as { cnt: number };
  if (existing.cnt > 0) return;

  const now = nowIso();
  const daysAgo = (d: number) => new Date(Date.now() - d * 86400 * 1000).toISOString();

  // 1. Seed Profiles (Mock Accounts clearly flagged is_mock = 1)
  const insertProfile = db.prepare(
    `INSERT INTO profiles (id, email, password_hash, display_name, role, is_mock, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
  );

  const users = [
    ["user-admin-1", "admin@playforge.local", "Admin1234!", "ผู้ดูแลระบบ Playforge", "admin"],
    ["user-seller-1", "seller1@playforge.local", "Seller1234!", "สตูดิโอเขี้ยวไฟ", "seller"],
    ["user-seller-2", "seller2@playforge.local", "Seller1234!", "เมฆาอินดี้ แล็บ", "seller"],
    ["user-seller-3", "seller3@playforge.local", "Seller1234!", "สยามพิกเซล เวิร์กส์", "seller"],
    ["user-seller-pending", "pending-seller@playforge.local", "Seller1234!", "ดาวตกเกมส์", "player"],
    ["user-player-1", "player1@playforge.local", "Player1234!", "ต้นกล้า (ผู้เล่นจำลอง)", "player"],
    ["user-player-2", "player2@playforge.local", "Player1234!", "มิ้นต์ (ผู้เล่นจำลอง)", "player"],
  ] as const;

  for (const [id, email, pw, name, role] of users) {
    insertProfile.run(id, email, hashSeedPassword(pw), name, role, daysAgo(10), now);
  }

  // 2. Seed Sellers (3 approved + 1 pending in Admin Queue)
  const insertSeller = db.prepare(
    `INSERT INTO sellers (
      id, user_id, studio_name, slug, bio, contact_email, contact_phone,
      payout_account_note, rights_statement, provider_seller_ref, kyc_status,
      status, review_note, reviewed_by, reviewed_at, is_mock, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );

  insertSeller.run(
    "seller-1",
    "user-seller-1",
    "สตูดิโอเขี้ยวไฟ (ข้อมูลจำลอง)",
    "kiewfai-studio",
    "สตูดิโออินดี้ไทยผู้พัฒนาเกมแอ็กชันและกลยุทธ์ที่รองรับทั้ง Windows และเบราว์เซอร์",
    "seller1@playforge.local",
    "080-000-0001",
    "บัญชีรับเงินจำลอง • กสิกรไทย xxx-x-x0001-x",
    "ยืนยันสิทธิ์เชิงพาณิชย์ 100% สำหรับซอร์สโค้ด ภาพ เสียง และดนตรีประกอบทั้งหมด",
    "mock_psp_seller_001",
    "verified",
    "approved",
    "ตรวจเอกสารสิทธิ์และข้อมูลติดต่อครบถ้วน (ข้อมูลจำลอง)",
    "user-admin-1",
    daysAgo(9),
    daysAgo(10),
    now
  );

  insertSeller.run(
    "seller-2",
    "user-seller-2",
    "เมฆาอินดี้ แล็บ (ข้อมูลจำลอง)",
    "mekha-indie",
    "ผู้สร้างเกมผจญภัยและจำลองสถานการณ์กลิ่นอายวัฒนธรรมไทยร่วมสมัย",
    "seller2@playforge.local",
    "080-000-0002",
    "บัญชีรับเงินจำลอง • ไทยพาณิชย์ xxx-x-x0002-x",
    "ชิ้นงานศิลปะและดนตรีผลิตเองทั้งหมด มีเอกสารสิทธิ์เสียงประกอบครบถ้วน",
    "mock_psp_seller_002",
    "verified",
    "approved",
    "ผ่านการตรวจสอบมาตรฐานผู้พัฒนา Phase 1",
    "user-admin-1",
    daysAgo(9),
    daysAgo(10),
    now
  );

  insertSeller.run(
    "seller-3",
    "user-seller-3",
    "สยามพิกเซล เวิร์กส์ (ข้อมูลจำลอง)",
    "siampixel-works",
    "ทีมพัฒนาเกมอาร์เคดและไซไฟที่ออกแบบให้เล่นได้ลื่นไหลบนเว็บทุกอุปกรณ์",
    "seller3@playforge.local",
    "080-000-0003",
    "บัญชีรับเงินจำลอง • กรุงไทย xxx-x-x0003-x",
    "พิกเซลอาร์ตวาดเองและเปิดเผยส่วนที่ใช้ AI ช่วยร่างพื้นผิวอย่างชัดเจน",
    "mock_psp_seller_003",
    "verified",
    "approved",
    "ผ่านการตรวจสอบเอกสารสิทธิ์และนโยบายเปิดเผย AI",
    "user-admin-1",
    daysAgo(8),
    daysAgo(9),
    now
  );

  insertSeller.run(
    "seller-pending-1",
    "user-seller-pending",
    "ดาวตกเกมส์ (รอตรวจ)",
    "meteor-games",
    "สตูดิโอน้องใหม่พัฒนาเกมอินดี้แนวสยองขวัญและเอาชีวิตรอด (ข้อมูลจำลองในคิวรอตรวจ)",
    "pending-seller@playforge.local",
    "080-000-0004",
    "ยังไม่ผูกบัญชีจริง (รอ Phase 2 KYC)",
    "แนบคำรับรองสิทธิ์ต้นฉบับและที่มาของ Asset ครบถ้วน",
    null,
    "pending",
    "pending",
    null,
    null,
    null,
    daysAgo(1),
    now
  );

  // 3. Seed 5 Published Thai Sample Games + 1 Draft Game (hidden from storefront!)
  const insertGame = db.prepare(
    `INSERT INTO games (
      id, game_code, seller_id, slug, title, tagline, description, category,
      tags_json, price_satang, currency, languages_json, content_warnings_json,
      system_requirements_json, refund_policy, rights_declaration, ai_disclosure,
      cover_image_url, screenshots_json, trailer_note, platform_coverage_note,
      status, review_note, featured, is_mock, published_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'THB', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  );

  insertGame.run(
    "game-00001",
    "00001",
    "seller-1",
    "ember-knight-genesis",
    "อัศวินเตาหลอม: ปฐมบท (ข้อมูลจำลอง)",
    "แอ็กชันโร้กไลต์หลบหลีกและฟาดค้อนเพลิงกลางโรงหลอมโบราณ",
    "เกมตัวอย่างรหัส 00001 ตามแผน Playforge ราคาเดียว 149 บาท ครอบคลุมทั้งเวอร์ชัน Windows (รองรับรุ่น 1.0 และอัปเดต 1.1) และเกมเว็บเวอร์ชันเต็ม พร้อมเดโมเว็บให้ทดลองเล่นได้ทันทีโดยไม่ต้องติดตั้ง ผู้เล่นจะต้องควบคุมอัศวินเตาหลอมเก็บแกนพลังงานและฝ่าลูกไฟแมกมาในแต่ละด่าน",
    "แอ็กชัน",
    JSON.stringify(["โร้กไลต์", "แอ็กชัน", "เล่นบนเว็บ", "Windows"]),
    14900,
    JSON.stringify(["ไทย", "อังกฤษ"]),
    JSON.stringify(["เอฟเฟกต์แสงแฟลชจากการต่อสู้", "ความรุนแรงสไตล์แฟนตาซี"]),
    JSON.stringify({
      os: "Windows 10 / 11 (64-bit)",
      processor: "Intel Core i3 หรือเทียบเท่า",
      memory: "4 GB RAM",
      graphics: "รองรับ DirectX 11 หรือ WebGL 2",
      storage: "500 MB (ไฟล์ตัวอย่าง .zip ขนาดเล็กสำหรับทดสอบ)",
      browser: "Chrome / Edge / Firefox รุ่นปัจจุบัน",
    }),
    "ขอคืนเงินได้ภายใน 14 วันหลังซื้อ หากพบปัญหาไม่สามารถเปิดเล่นได้หรือยังไม่ได้ดาวน์โหลดใช้งานเกินเกณฑ์ที่กำหนด (เมื่ออนุมัติคืนเงิน สิทธิ์เข้าถึงครั้งใหม่จะถูกระงับทันที)",
    "สตูดิโอเขี้ยวไฟถือสิทธิ์เชิงพาณิชย์เต็มรูปแบบสำหรับโค้ด ภาพประกอบ และเสียงทั้งหมด",
    "ไม่ได้ใช้ AI สร้างภาพหลักหรือโค้ด ใช้ AI ช่วยตรวจคำสะกดบทบรรยายภาษาไทยเท่านั้น",
    "/art/ember-knight-cover.svg",
    JSON.stringify(["/art/ember-knight-cover.svg", "/art/ember-knight-shot1.svg", "/art/ember-knight-shot2.svg"]),
    "ตัวอย่างเกมเพลย์โหมดหลบหลีกและแดชอมตะ — กดปุ่มทดลองเล่นเดโมด้านขวาเพื่อเล่นจริงในเบราว์เซอร์ได้ทันที",
    "ราคาเดียว ฿149 ครอบคลุม Windows (v1.0 และ v1.1) + เกมเว็บเต็มรูปแบบ + เดโมเว็บฟรี",
    "published",
    "ผ่านการตรวจเนื้อหา สิทธิ์ และความปลอดภัยครบถ้วน",
    1,
    daysAgo(5),
    daysAgo(6),
    now
  );

  insertGame.run(
    "game-00002",
    "00002",
    "seller-2",
    "starpath-siam-chronicles",
    "เส้นทางแสงดาว: ลำนำสยาม (ข้อมูลจำลอง)",
    "เกมผจญภัยไขปริศนาเชื่อมต่อกลุ่มดาวเหนือน่านฟ้าโบราณ",
    "ออกเดินทางสู่หอดูดาวโบราณ ไขปริศนาจุดแสงดาวให้ครบทุกดวงในแต่ละกลุ่มดาวเพื่อปลดล็อกตำนานสยาม รองรับการเล่นทันทีบนเว็บเบราว์เซอร์และไฟล์ติดตั้งสำหรับ Windows",
    "ผจญภัย",
    JSON.stringify(["ปริศนา", "ผจญภัย", "อินดี้ไทย", "เล่นบนเว็บ"]),
    24900,
    JSON.stringify(["ไทย", "อังกฤษ"]),
    JSON.stringify(["เหมาะสำหรับทุกวัย"]),
    JSON.stringify({
      os: "Windows 10 / 11 (64-bit)",
      processor: "Dual-core 2.0 GHz",
      memory: "4 GB RAM",
      graphics: "Integrated Graphics",
      storage: "350 MB",
      browser: "เบราว์เซอร์สมัยใหม่ทุกตัว",
    }),
    "ขอคืนเงินได้ภายใน 14 วันตามนโยบาย Playforge",
    "เมฆาอินดี้ แล็บ ถือสิทธิ์เผยแพร่ต้นฉบับและเอกสารสิทธิ์ดนตรีประกอบครบถ้วน",
    "ใช้ AI ช่วยวางพาเลตต์สีคอนเซปต์เบื้องต้น ภาพในเกมทั้งหมดวาดใหม่โดยศิลปินในทีม",
    "/art/starpath-cover.svg",
    JSON.stringify(["/art/starpath-cover.svg", "/art/starpath-shot1.svg"]),
    "ทดลองไขปริศนากลุ่มดาว 3x3 ได้ทันทีในเดโมเว็บ",
    "ราคาเดียว ฿249 ครอบคลุม Windows (v1.0) + เกมเว็บเต็มรูปแบบ + เดโมเว็บฟรี",
    "published",
    "อนุมัติเผยแพร่ (ข้อมูลจำลอง)",
    0,
    daysAgo(4),
    daysAgo(5),
    now
  );

  insertGame.run(
    "game-00003",
    "00003",
    "seller-3",
    "mecha-depot-2099",
    "โกดังจักรกล 2099 (ข้อมูลจำลอง)",
    "อาร์เคดป้อมป้องกันสายพานจักรกล ราคาประหยัด เล่นบนเว็บได้ทันที",
    "เกมยิงสกัดโดรนบุกรุกในโรงงานอัตโนมัติปี 2099 ออกแบบมาเพื่อเล่นได้ทันทีบนเว็บเบราว์เซอร์โดยไม่ต้องติดตั้ง ราคาตัวอย่าง ฿49 ตามกรณีศึกษาส่วนแบ่งรายได้ในแผน",
    "อาร์เคด",
    JSON.stringify(["ไซไฟ", "อาร์เคด", "เล่นบนเว็บ", "ราคาประหยัด"]),
    4900,
    JSON.stringify(["ไทย", "อังกฤษ"]),
    JSON.stringify(["การต่อสู้แบบอาร์เคดไซไฟ"]),
    JSON.stringify({
      browser: "Chrome / Edge / Firefox / Safari ที่รองรับ HTML5 Canvas",
      memory: "2 GB RAM",
    }),
    "ขอคืนเงินได้ภายใน 14 วันหากไม่สามารถเข้าเล่นผ่านเบราว์เซอร์ที่รองรับได้",
    "สยามพิกเซล เวิร์กส์ รับรองสิทธิ์เชิงพาณิชย์ของไฟล์เกมทั้งหมด",
    "ใช้เครื่องมือ AI ที่มีใบอนุญาตเชิงพาณิชย์ช่วยสร้างพื้นผิวฉากหลังบางส่วน",
    "/art/mecha-depot-cover.svg",
    JSON.stringify(["/art/mecha-depot-cover.svg", "/art/mecha-depot-shot1.svg"]),
    "เกมเว็บ 100% — กดลองเดโมเพื่อทดสอบการเล็งยิงสกัดโดรนได้ทันที",
    "ราคาเดียว ฿49 สำหรับเกมเว็บเต็มรูปแบบ (มีเดโมเว็บฟรี • ไม่มีไฟล์ Windows)",
    "published",
    "อนุมัติเผยแพร่",
    0,
    daysAgo(3),
    daysAgo(4),
    now
  );

  insertGame.run(
    "game-00004",
    "00004",
    "seller-1",
    "sky-spire-tactics",
    "หอคอยเมฆา: ศึกสายลม (ข้อมูลจำลอง)",
    "เกมวางแผนกลยุทธ์ผลัดเดินบนเกาะลอยฟ้า เวอร์ชันเต็มสำหรับ Windows",
    "วางหมากกองทัพนักรบสายลมบนตารางลอยฟ้า ชิงความได้เปรียบเชิงพื้นที่เพื่อยึดหอคอยเมฆา เกมตัวอย่างราคา ฿499 ที่มาพร้อมไฟล์ Windows หลายรุ่นให้ทดสอบการอัปเดตและย้อนรุ่น พร้อมเดโมเว็บทดลองระบบการต่อสู้",
    "วางแผนกลยุทธ์",
    JSON.stringify(["กลยุทธ์", "ผลัดเดิน", "Windows", "มีเดโมเว็บ"]),
    49900,
    JSON.stringify(["ไทย", "อังกฤษ", "ญี่ปุ่น"]),
    JSON.stringify(["การต่อสู้เชิงกลยุทธ์สไตล์แฟนตาซี"]),
    JSON.stringify({
      os: "Windows 10 / 11 (64-bit)",
      processor: "Intel Core i5 / Ryzen 5",
      memory: "8 GB RAM",
      graphics: "GTX 1050 หรือเทียบเท่า",
      storage: "1.2 GB",
      browser: "รองรับเดโมบนเว็บทุกเบราว์เซอร์หลัก",
    }),
    "ขอคืนเงินได้ภายใน 14 วันตามเงื่อนไข Playforge",
    "สตูดิโอเขี้ยวไฟเป็นเจ้าของลิขสิทธิ์แต่เพียงผู้เดียว",
    "ไม่มีการใช้ AI ในการสร้างชิ้นงานเกม",
    "/art/sky-spire-cover.svg",
    JSON.stringify(["/art/sky-spire-cover.svg", "/art/sky-spire-shot1.svg"]),
    "ทดลองระบบการเดินหมากในเดโมเว็บก่อนดาวน์โหลดตัวเต็มสำหรับ Windows",
    "ราคาเดียว ฿499 สำหรับเวอร์ชันเต็ม Windows (v1.1 และ v1.2) + เดโมเว็บทดลองเล่นฟรี",
    "published",
    "อนุมัติเผยแพร่",
    0,
    daysAgo(2),
    daysAgo(3),
    now
  );

  insertGame.run(
    "game-00005",
    "00005",
    "seller-2",
    "bangkok-midnight-kitchen",
    "ครัวราตรีบางกอก (ข้อมูลจำลอง)",
    "จำลองร้านสตรีตฟู้ดยามค่ำคืน ปรุงผัดไทย กะเพรา ต้มยำ เสิร์ฟทันใจ",
    "สวมบทพ่อครัวสตรีตฟู้ดใจกลางกรุงเทพฯ ยามดึก รับมือคลื่นลูกค้าหิวโหยและอัปเกรดเตาไฟ เล่นได้ทั้งบนเว็บและดาวน์โหลดลง Windows ในราคาเดียว",
    "จำลองสถานการณ์",
    JSON.stringify(["อาหารไทย", "แคชชวล", "Windows", "เล่นบนเว็บ"]),
    12900,
    JSON.stringify(["ไทย", "อังกฤษ"]),
    JSON.stringify(["เหมาะสำหรับทุกวัย"]),
    JSON.stringify({
      os: "Windows 10 / 11",
      memory: "4 GB RAM",
      storage: "400 MB",
      browser: "Chrome / Edge / Firefox / Safari",
    }),
    "ขอคืนเงินได้ภายใน 14 วันตามเงื่อนไขมาตรฐาน",
    "สร้างโดยเมฆาอินดี้ แล็บ มีสิทธิ์เผยแพร่ครบถ้วน",
    "ไม่ใช้ AI ในภาพและเสียงประกอบ",
    "/art/midnight-kitchen-cover.svg",
    JSON.stringify(["/art/midnight-kitchen-cover.svg", "/art/midnight-kitchen-shot1.svg"]),
    "กดลองเล่นเดโมเพื่อทดสอบการรับออเดอร์ด้วยปุ่ม 1-4 หรือคลิกได้เลย",
    "ราคาเดียว ฿129 ครอบคลุม Windows (v1.0) + เกมเว็บเต็มรูปแบบ + เดโมเว็บฟรี",
    "published",
    "อนุมัติเผยแพร่",
    0,
    daysAgo(1),
    daysAgo(2),
    now
  );

  // Draft game by Seller 1 (MUST NOT appear in storefront or GET /api/games!)
  insertGame.run(
    "game-draft-001",
    "00006",
    "seller-1",
    "shadow-protocol-draft",
    "โปรเจกต์ลับ: เงาอสุรา (ฉบับร่าง — ยังไม่เผยแพร่)",
    "เกมฉบับร่างของสตูดิโอเขี้ยวไฟสำหรับทดสอบว่าไม่โผล่บนหน้าร้าน",
    "เกมนี้อยู่ในสถานะฉบับร่าง (draft) ผู้เล่นทั่วไปและผู้ขายรายอื่นต้องไม่เห็นและไม่สามารถแก้ไขได้",
    "แอ็กชัน",
    JSON.stringify(["ร่าง"]),
    19900,
    JSON.stringify(["ไทย"]),
    JSON.stringify([]),
    JSON.stringify({ os: "Windows 11" }),
    "มาตรฐาน Playforge",
    "กำลังเตรียมเอกสารสิทธิ์",
    "ยังไม่ระบุ",
    "/art/ember-knight-cover.svg",
    JSON.stringify(["/art/ember-knight-cover.svg"]),
    "",
    "ยังไม่เปิดจำหน่าย",
    "draft",
    null,
    0,
    null,
    daysAgo(1),
    now
  );

  // 4. Seed Real Local Build Files (Windows ZIPs + Playable HTML5 Canvas Mini-Games)
  const insertBuild = db.prepare(
    `INSERT INTO builds (
      id, game_id, version, platform, build_type, storage_zone, storage_key,
      file_name, file_size_bytes, sha256_hash, mime_type, scan_status, scan_detail,
      review_status, review_note, reviewed_by, reviewed_at, is_active, changelog,
      rights_confirmed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );

  function seedWindowsZip(params: {
    id: string;
    gameId: string;
    gameCode: string;
    slug: string;
    title: string;
    version: string;
    zone: "published" | "quarantine";
    scanStatus: "clean" | "infected" | "pending";
    scanDetail: string;
    reviewStatus: "approved" | "pending" | "superseded" | "rejected";
    reviewNote: string | null;
    isActive: number;
    changelog: string;
    createdAt: string;
    reviewedAt: string | null;
  }) {
    const fileName = `${params.slug}-win-v${params.version}.zip`;
    const storageKey = `${params.gameCode}_win_v${params.version}_${fileName}`;
    const zipBuf = createSimpleZipBuffer([
      {
        name: "README.txt",
        content: [
          `Playforge Sample Windows Package (Mock Build)`,
          `Game: ${params.title} (${params.gameCode})`,
          `Version: ${params.version}`,
          `Changelog: ${params.changelog}`,
          ``,
          `นี่คือไฟล์ตัวอย่างแพ็กเกจ Windows สำหรับทดสอบระบบดาวน์โหลด ลิงก์อายุสั้น SHA-256 และการย้อนรุ่นใน Playforge Phase 1`,
        ].join("\r\n"),
      },
      {
        name: "manifest.json",
        content: JSON.stringify(
          {
            gameCode: params.gameCode,
            slug: params.slug,
            version: params.version,
            platform: "windows",
            mockPackage: true,
            changelog: params.changelog,
          },
          null,
          2
        ),
      },
    ]);
    const saved = saveSeededPublishedFile(zipBuf, storageKey, params.zone);
    insertBuild.run(
      params.id,
      params.gameId,
      params.version,
      "windows",
      "full",
      params.zone,
      storageKey,
      fileName,
      saved.fileSizeBytes,
      saved.sha256Hash,
      "application/zip",
      params.scanStatus,
      params.scanDetail,
      params.reviewStatus,
      params.reviewNote,
      params.reviewedAt ? "user-admin-1" : null,
      params.reviewedAt,
      params.isActive,
      params.changelog,
      params.createdAt
    );
  }

  function seedWebHtml(params: {
    id: string;
    gameId: string;
    gameCode: string;
    slug: string;
    version: string;
    buildType: "demo" | "full";
    changelog: string;
    createdAt: string;
  }) {
    const fileName = `${params.slug}-web-${params.buildType}-v${params.version}.html`;
    const storageKey = `${params.gameCode}_web_${params.buildType}_v${params.version}.html`;
    const html = buildPlayableHtmlGame(params.slug, params.buildType, params.version);
    const saved = saveSeededPublishedFile(Buffer.from(html, "utf8"), storageKey, "published");
    insertBuild.run(
      params.id,
      params.gameId,
      params.version,
      "web",
      params.buildType,
      "published",
      storageKey,
      fileName,
      saved.fileSizeBytes,
      saved.sha256Hash,
      "text/html; charset=utf-8",
      "clean",
      "MockClamAV: ผ่านการสแกนไฟล์ HTML5 Web Bundle",
      "approved",
      "ผ่านการตรวจ Sandbox และอนุมัติเผยแพร่",
      "user-admin-1",
      params.createdAt,
      1,
      params.changelog,
      params.createdAt
    );
  }

  // Game 00001: Windows v1.0 (approved, historical for rollback!) + Windows v1.1 (active!) + Web Demo + Web Full + Quarantine v1.2 (pending admin review!)
  seedWindowsZip({
    id: "build-00001-win-10",
    gameId: "game-00001",
    gameCode: "00001",
    slug: "ember-knight-genesis",
    title: "อัศวินเตาหลอม: ปฐมบท",
    version: "1.0.0",
    zone: "published",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม",
    reviewStatus: "approved",
    reviewNote: "อนุมัติรุ่นเปิดตัว v1.0.0 (เก็บไว้สำหรับย้อนรุ่นได้)",
    isActive: 0,
    changelog: "รุ่นเปิดตัวแรก (v1.0.0) — ด่านโรงหลอม 1–5",
    createdAt: daysAgo(6),
    reviewedAt: daysAgo(5),
  });

  seedWindowsZip({
    id: "build-00001-win-11",
    gameId: "game-00001",
    gameCode: "00001",
    slug: "ember-knight-genesis",
    title: "อัศวินเตาหลอม: ปฐมบท",
    version: "1.1.0",
    zone: "published",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม",
    reviewStatus: "approved",
    reviewNote: "อนุมัติรุ่นอัปเดต v1.1.0",
    isActive: 1,
    changelog: "อัปเดต v1.1.0 — ปรับสมดุลลูกไฟแมกมา เพิ่มรองรับจอยสติ๊กและแก้บั๊กเฟรมเรต",
    createdAt: daysAgo(3),
    reviewedAt: daysAgo(2),
  });

  seedWindowsZip({
    id: "build-00001-win-12-pending",
    gameId: "game-00001",
    gameCode: "00001",
    slug: "ember-knight-genesis",
    title: "อัศวินเตาหลอม: ปฐมบท",
    version: "1.2.0-rc1",
    zone: "quarantine",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม (อยู่ใน Quarantine รอผู้ดูแลอนุมัติ)",
    reviewStatus: "pending",
    reviewNote: null,
    isActive: 0,
    changelog: "รุ่นทดสอบ v1.2.0-rc1 — เพิ่มโหมดบอสและฉากใหม่ (ยังไม่อนุมัติ ห้ามเข้าถึงจากหน้าร้าน)",
    createdAt: daysAgo(0.5),
    reviewedAt: null,
  });

  seedWebHtml({
    id: "build-00001-web-demo",
    gameId: "game-00001",
    gameCode: "00001",
    slug: "ember-knight-genesis",
    version: "1.1.0",
    buildType: "demo",
    changelog: "เดโมเว็บด่าน 1 (45 วินาที)",
    createdAt: daysAgo(5),
  });

  seedWebHtml({
    id: "build-00001-web-full",
    gameId: "game-00001",
    gameCode: "00001",
    slug: "ember-knight-genesis",
    version: "1.1.0",
    buildType: "full",
    changelog: "เกมเว็บเวอร์ชันเต็มไม่จำกัดด่านและเวลา",
    createdAt: daysAgo(5),
  });

  // Game 00002: Windows v1.0 + Web Demo + Web Full
  seedWindowsZip({
    id: "build-00002-win-10",
    gameId: "game-00002",
    gameCode: "00002",
    slug: "starpath-siam-chronicles",
    title: "เส้นทางแสงดาว: ลำนำสยาม",
    version: "1.0.0",
    zone: "published",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม",
    reviewStatus: "approved",
    reviewNote: "อนุมัติเผยแพร่",
    isActive: 1,
    changelog: "รุ่นเปิดตัว v1.0.0 ครบ 24 กลุ่มดาว",
    createdAt: daysAgo(4),
    reviewedAt: daysAgo(4),
  });
  seedWebHtml({
    id: "build-00002-web-demo",
    gameId: "game-00002",
    gameCode: "00002",
    slug: "starpath-siam-chronicles",
    version: "1.0.0",
    buildType: "demo",
    changelog: "เดโมปริศนากลุ่มดาว 3x3",
    createdAt: daysAgo(4),
  });
  seedWebHtml({
    id: "build-00002-web-full",
    gameId: "game-00002",
    gameCode: "00002",
    slug: "starpath-siam-chronicles",
    version: "1.0.0",
    buildType: "full",
    changelog: "เวอร์ชันเต็มปลดล็อกด่าน 3x3 ถึง 5x5",
    createdAt: daysAgo(4),
  });

  // Game 00003: Web Only (Demo + Full)
  seedWebHtml({
    id: "build-00003-web-demo",
    gameId: "game-00003",
    gameCode: "00003",
    slug: "mecha-depot-2099",
    version: "1.0.2",
    buildType: "demo",
    changelog: "เดโมเว็บโกดังจักรกล",
    createdAt: daysAgo(3),
  });
  seedWebHtml({
    id: "build-00003-web-full",
    gameId: "game-00003",
    gameCode: "00003",
    slug: "mecha-depot-2099",
    version: "1.0.2",
    buildType: "full",
    changelog: "เกมเว็บเต็มรูปแบบไม่จำกัดรอบ",
    createdAt: daysAgo(3),
  });

  // Game 00004: Windows v1.1 (historical) + v1.2 (active) + Web Demo
  seedWindowsZip({
    id: "build-00004-win-11",
    gameId: "game-00004",
    gameCode: "00004",
    slug: "sky-spire-tactics",
    title: "หอคอยเมฆา: ศึกสายลม",
    version: "1.1.0",
    zone: "published",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม",
    reviewStatus: "approved",
    reviewNote: "อนุมัติรุ่น v1.1.0",
    isActive: 0,
    changelog: "รุ่น 1.1.0 — แคมเปญหลัก",
    createdAt: daysAgo(3),
    reviewedAt: daysAgo(3),
  });
  seedWindowsZip({
    id: "build-00004-win-12",
    gameId: "game-00004",
    gameCode: "00004",
    slug: "sky-spire-tactics",
    title: "หอคอยเมฆา: ศึกสายลม",
    version: "1.2.0",
    zone: "published",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม",
    reviewStatus: "approved",
    reviewNote: "อนุมัติรุ่น v1.2.0",
    isActive: 1,
    changelog: "รุ่น 1.2.0 — เพิ่มแผนที่เกาะลอยฟ้าและโหมดท้าทาย",
    createdAt: daysAgo(2),
    reviewedAt: daysAgo(2),
  });
  seedWebHtml({
    id: "build-00004-web-demo",
    gameId: "game-00004",
    gameCode: "00004",
    slug: "sky-spire-tactics",
    version: "1.2.0",
    buildType: "demo",
    changelog: "เดโมเว็บทดสอบการเดินหมาก",
    createdAt: daysAgo(2),
  });

  // Game 00005: Windows v1.0 + Web Demo + Web Full
  seedWindowsZip({
    id: "build-00005-win-10",
    gameId: "game-00005",
    gameCode: "00005",
    slug: "bangkok-midnight-kitchen",
    title: "ครัวราตรีบางกอก",
    version: "1.0.0",
    zone: "published",
    scanStatus: "clean",
    scanDetail: "MockClamAV: ไม่พบภัยคุกคาม",
    reviewStatus: "approved",
    reviewNote: "อนุมัติเผยแพร่",
    isActive: 1,
    changelog: "รุ่นเปิดตัว v1.0.0 พร้อมเมนูสตรีตฟู้ดไทย",
    createdAt: daysAgo(1),
    reviewedAt: daysAgo(1),
  });
  seedWebHtml({
    id: "build-00005-web-demo",
    gameId: "game-00005",
    gameCode: "00005",
    slug: "bangkok-midnight-kitchen",
    version: "1.0.0",
    buildType: "demo",
    changelog: "เดโมครัวราตรี 45 วินาที",
    createdAt: daysAgo(1),
  });
  seedWebHtml({
    id: "build-00005-web-full",
    gameId: "game-00005",
    gameCode: "00005",
    slug: "bangkok-midnight-kitchen",
    version: "1.0.0",
    buildType: "full",
    changelog: "เกมเว็บเต็มรูปแบบกะดึกไม่จำกัดเวลา",
    createdAt: daysAgo(1),
  });

  // 5. Seed 1 Paid Mock Order + Entitlement + Payment + Ledger Entries for player1 (Game 00001)
  const split = computeOrderSplit(14900, APP_CONFIG.defaultCommissionBps);
  const orderTime = daysAgo(2);

  db.prepare(
    `INSERT INTO orders (id, order_no, buyer_id, idempotency_key, status, total_satang, currency, commission_bps, is_mock, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'paid', ?, 'THB', ?, 1, ?, ?)`
  ).run(
    "order-seed-0001",
    "PF-MOCK-2026-0001",
    "user-player-1",
    "seed-idem-player1-00001",
    split.totalSatang,
    split.commissionBps,
    orderTime,
    orderTime
  );

  db.prepare(
    `INSERT INTO order_items (id, order_id, game_id, game_title_snapshot, unit_price_satang, commission_bps_snapshot, platform_fee_satang, seller_net_satang, platform_coverage_snapshot)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    "order-item-seed-0001",
    "order-seed-0001",
    "game-00001",
    "อัศวินเตาหลอม: ปฐมบท (ข้อมูลจำลอง)",
    split.totalSatang,
    split.commissionBps,
    split.platformFeeSatang,
    split.sellerNetSatang,
    "ราคาเดียว ฿149 ครอบคลุม Windows (v1.0 และ v1.1) + เกมเว็บเต็มรูปแบบ"
  );

  db.prepare(
    `INSERT INTO payments (id, order_id, provider, provider_payment_id, payment_method, status, amount_satang, currency, provider_fee_satang, raw_payload_json, created_at, updated_at)
     VALUES (?, ?, 'mock_psp', 'mock_pay_seed_0001', 'mock_promptpay', 'succeeded', ?, 'THB', 246, ?, ?, ?)`
  ).run(
    "payment-seed-0001",
    "order-seed-0001",
    split.totalSatang,
    JSON.stringify({ mode: "mock", method: "promptpay", seeded: true }),
    orderTime,
    orderTime
  );

  db.prepare(
    `INSERT INTO payment_events (id, provider, provider_event_id, order_id, event_type, signature_valid, processed, payload_json, created_at)
     VALUES (?, 'mock_psp', 'evt_seed_0001', ?, 'payment.succeeded', 1, 1, ?, ?)`
  ).run(
    "pevt-seed-0001",
    "order-seed-0001",
    JSON.stringify({ eventId: "evt_seed_0001", orderId: "order-seed-0001", amountSatang: split.totalSatang, currency: "THB" }),
    orderTime
  );

  db.prepare(
    `INSERT INTO entitlements (id, user_id, game_id, order_id, status, granted_at)
     VALUES (?, ?, ?, ?, 'active', ?)`
  ).run("ent-seed-0001", "user-player-1", "game-00001", "order-seed-0001", orderTime);

  const insertLedger = db.prepare(
    `INSERT INTO ledger_entries (id, order_id, refund_id, payout_id, seller_id, entry_type, amount_satang, currency, reference_entry_id, note, is_mock, created_at)
     VALUES (?, ?, NULL, NULL, ?, ?, ?, 'THB', NULL, ?, 1, ?)`
  );
  insertLedger.run("ldg-seed-1", "order-seed-0001", "seller-1", "sale_gross", split.totalSatang, "ยอดขายจำลอง PF-MOCK-2026-0001", orderTime);
  insertLedger.run("ldg-seed-2", "order-seed-0001", "seller-1", "platform_commission", split.platformFeeSatang, "ส่วนแบ่งแพลตฟอร์มจำลอง 15%", orderTime);
  insertLedger.run("ldg-seed-3", "order-seed-0001", "seller-1", "seller_earning", split.sellerNetSatang, "ส่วนแบ่งผู้ขายรอจ่ายจำลอง", orderTime);
  insertLedger.run("ldg-seed-4", "order-seed-0001", "seller-1", "payment_fee", -246, "ต้นทุนรับชำระจำลอง PromptPay 1.65%", orderTime);

  // 6. Seed Sample Telemetry & Audit Logs
  const insertTel = db.prepare(
    `INSERT INTO telemetry_events (id, event_type, user_id, game_id, is_mock, metadata_json, created_at)
     VALUES (?, ?, ?, ?, 1, '{}', ?)`
  );
  insertTel.run("tel-1", "game_view", "user-player-1", "game-00001", daysAgo(2));
  insertTel.run("tel-2", "demo_start", "user-player-1", "game-00001", daysAgo(2));
  insertTel.run("tel-3", "purchase_complete", "user-player-1", "game-00001", daysAgo(2));
  insertTel.run("tel-4", "first_launch", "user-player-1", "game-00001", daysAgo(1.9));
  insertTel.run("tel-5", "game_view", "user-player-2", "game-00002", daysAgo(1));
  insertTel.run("tel-6", "demo_start", "user-player-2", "game-00002", daysAgo(1));

  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, target_type, target_id, reason, diff_json, created_at)
     VALUES (?, 'user-admin-1', 'admin', 'seed.initialized', 'system', 'phase1-mock', 'สร้างข้อมูลตัวอย่างจำลองสำหรับ Phase 1 (5 เกม, 3 ร้านอนุมัติ, 1 ร้านรอตรวจ)', '{}', ?)`
  ).run("audit-seed-1", daysAgo(5));
}
