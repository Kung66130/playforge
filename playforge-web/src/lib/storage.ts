import crypto from "node:crypto";
import { scanFile } from "./clamav";
import { usingDrive, putDrive, readDrive, promoteDrive } from "./drive";
import { isR2Configured, putR2Quarantine, promoteR2ToPublished, readR2 } from "./r2-adapter";
import fs from "node:fs";
import path from "node:path";
import { APP_CONFIG, checkMalwareScannerReady, getStorageRoot } from "./config";
import type { BuildPlatform, ScanStatus, StorageZone } from "./types";

const EICAR_SIGNATURE =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export interface ScanResult {
  status: ScanStatus;
  detail: string;
}

export interface StoredFileMeta {
  storageZone: StorageZone;
  storageKey: string;
  fileName: string;
  fileSizeBytes: number;
  sha256Hash: string;
  mimeType: string;
  scan: ScanResult;
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function getZoneDir(zone: StorageZone): string {
  const dir = path.join(getStorageRoot(), zone);
  ensureDir(dir);
  return dir;
}

export function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || "build.bin");
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "build.bin";
}

export function computeSha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * Only local mock mode can use synthetic scan results.
 */
export async function validateAndScanUpload(
  buf: Buffer,
  fileName: string,
  platform: BuildPlatform
): Promise<{ ok: true; mimeType: string; scan: ScanResult } | { ok: false; error: string }> {
  const scannerGuard = checkMalwareScannerReady();
  if (!scannerGuard.ok && !(usingDrive() && process.env.DATABASE_URL)) {
    return scannerGuard;
  }

  if (buf.length === 0) {
    return { ok: false, error: "ไฟล์ว่างเปล่า ไม่สามารถอัปโหลดได้" };
  }
  if (buf.length > APP_CONFIG.maxUploadBytes) {
    return {
      ok: false,
      error: `ไฟล์ขนาดเกินกำหนด (${Math.round(APP_CONFIG.maxUploadBytes / (1024 * 1024))} MB สำหรับโหมดพัฒนา)`,
    };
  }

  const ext = path.extname(fileName).toLowerCase();
  const forbiddenRaw = [".exe", ".msi", ".bat", ".cmd", ".ps1", ".scr", ".dll", ".vbs"];
  if (forbiddenRaw.includes(ext)) {
    return {
      ok: false,
      error: `ไม่อนุญาตให้อัปโหลดไฟล์นามสกุล ${ext} โดยตรง กรุณาบีบอัดเป็น .zip เพื่อส่งเข้าคิวสแกนและตรวจสอบ`,
    };
  }

  if (platform === "windows" && ext !== ".zip") {
    return { ok: false, error: "บิลด์สำหรับ Windows ต้องเป็นไฟล์แพ็กเกจ .zip เท่านั้น" };
  }
  if (platform === "web" && ext !== ".html" && ext !== ".htm" && ext !== ".zip") {
    return { ok: false, error: "บิลด์สำหรับเว็บต้องเป็นไฟล์ .html หรือ .zip เท่านั้น" };
  }

  const mimeType =
    ext === ".zip" ? "application/zip" : "text/html; charset=utf-8";

  if (APP_CONFIG.clamavHost) {
    try {
      const status = await scanFile(buf, APP_CONFIG.clamavHost);
      return { ok: true, mimeType, scan: { status, detail: "ClamAV: " + status } };
    } catch {
      return { ok: false, error: "ตรวจไฟล์ด้วย ClamAV ไม่สำเร็จ กรุณาลองใหม่" };
    }
  }
  if (usingDrive()) {
    if (!process.env.DATABASE_URL) return {ok:false,error:"ต้องเชื่อมฐานข้อมูลก่อนรับไฟล์"};
    return {ok:true,mimeType,scan:{status:"pending",detail:"รอผลตรวจ ClamAV"}};
  }
  // Mock ClamAV content inspection
  const sampleText = buf.subarray(0, Math.min(buf.length, 65536)).toString("utf8");
  if (
    sampleText.includes(EICAR_SIGNATURE) ||
    sampleText.includes("PLAYFORGE_TEST_INFECTED") ||
    fileName.toLowerCase().includes("infected")
  ) {
    return {
      ok: true,
      mimeType,
      scan: {
        status: "infected",
        detail: "MockClamAV: ตรวจพบลายเซ็นไฟล์ต้องสงสัย (EICAR/Test Malware Signature) — กักกันไว้ใน Quarantine",
      },
    };
  }

  if (
    sampleText.includes("PLAYFORGE_TEST_SCAN_FAIL") ||
    fileName.toLowerCase().includes("scanfail")
  ) {
    return {
      ok: true,
      mimeType,
      scan: {
        status: "failed",
        detail: "MockClamAV: ไม่สามารถถอดรหัสแพ็กเกจเพื่อสแกนได้ กรุณาตรวจสอบไฟล์และอัปโหลดใหม่",
      },
    };
  }

  return {
    ok: true,
    mimeType,
    scan: {
      status: "clean",
      detail: "MockClamAV: ไม่พบภัยคุกคาม (รอผู้ดูแลระบบตรวจสอบและอนุมัติก่อนเผยแพร่)",
    },
  };
}

export async function saveToQuarantine(
  buf: Buffer,
  originalFileName: string,
  platform: BuildPlatform,
  gameCode: string,
  version: string
): Promise<{ ok: true; meta: StoredFileMeta } | { ok: false; error: string }> {
  const checked = await validateAndScanUpload(buf, originalFileName, platform);
  if (!checked.ok) {
    return checked;
  }

  const safeName = sanitizeFileName(originalFileName);
  const sha256Hash = computeSha256(buf);
  const uniquePrefix = `${gameCode}_${version.replace(/[^a-zA-Z0-9._-]/g, "_")}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  let storageKey = `${uniquePrefix}_${safeName}`;
  if (usingDrive()) storageKey = await putDrive(buf, storageKey);
  else if (isR2Configured()) await putR2Quarantine(storageKey, buf, checked.mimeType);
  else if (APP_CONFIG.mode === "live") throw new Error("R2 required");
  else fs.writeFileSync(path.join(getZoneDir("quarantine"), storageKey), buf);

  return {
    ok: true,
    meta: {
      storageZone: "quarantine",
      storageKey,
      fileName: safeName,
      fileSizeBytes: buf.length,
      sha256Hash,
      mimeType: checked.mimeType,
      scan: checked.scan,
    },
  };
}

export function saveSeededPublishedFile(
  buf: Buffer,
  storageKey: string,
  zone: StorageZone = "published"
): { fileSizeBytes: number; sha256Hash: string } {
  const fullPath = path.join(/*turbopackIgnore: true*/ getZoneDir(zone), storageKey);
  if (!fs.existsSync(/*turbopackIgnore: true*/ fullPath)) {
    fs.writeFileSync(/*turbopackIgnore: true*/ fullPath, buf);
  }
  const actualBuf = fs.readFileSync(/*turbopackIgnore: true*/ fullPath);
  return {
    fileSizeBytes: actualBuf.length,
    sha256Hash: computeSha256(actualBuf),
  };
}

export async function promoteQuarantineToPublished(storageKey: string, hash: string) {
  if (usingDrive()) return promoteDrive(storageKey, hash);
  if (isR2Configured()) return promoteR2ToPublished(storageKey);
  if (APP_CONFIG.mode === "live") throw new Error("R2 required");
  const srcPath = path.join(getZoneDir("quarantine"), storageKey);
  const dstPath = path.join(getZoneDir("published"), storageKey);
  if (!fs.existsSync(srcPath)) {
    if (fs.existsSync(dstPath)) {
      return storageKey;
    }
    throw new Error(`Quarantine file not found: ${storageKey}`);
  }
  fs.copyFileSync(srcPath, dstPath);
  return storageKey;
}

export async function readStoredBuildFile(zone: StorageZone, storageKey: string, hash: string) {
  if (usingDrive()) return readDrive(storageKey, zone, hash);
  if (isR2Configured()) return readR2(zone, storageKey);
  if (APP_CONFIG.mode === "live") throw new Error("R2 required");
  const safeKey = path.basename(storageKey);
  const fullPath = path.join(getZoneDir(zone), safeKey);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

// -----------------------------------------------------------------------------
// Short-lived HMAC-signed access tokens for downloads & web-game streams
// -----------------------------------------------------------------------------
export interface AccessTokenPayload {
  buildId: string;
  userId: string | null;
  purpose: "download" | "web_play";
  exp: number; // unix seconds
  nonce: string;
}

export function createSignedAccessToken(
  buildId: string,
  userId: string | null,
  purpose: "download" | "web_play",
  ttlSeconds = APP_CONFIG.defaultAccessTokenTtlSeconds
): { token: string; expiresAt: string } {
  const safeTtl = Math.max(1, Math.min(900, Math.round(ttlSeconds)));
  const exp = Math.floor(Date.now() / 1000) + safeTtl;
  const payload: AccessTokenPayload = {
    buildId,
    userId,
    purpose,
    exp,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", APP_CONFIG.accessTokenSecret)
    .update(encoded)
    .digest("base64url");
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySignedAccessToken(
  token: string
): { valid: true; payload: AccessTokenPayload } | { valid: false; reason: string } {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "รูปแบบลิงก์สิทธิ์ไม่ถูกต้อง" };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", APP_CONFIG.accessTokenSecret)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: "ลายเซ็นลิงก์สิทธิ์ไม่ถูกต้อง" };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AccessTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp < nowSec) {
      return { valid: false, reason: "ลิงก์ดาวน์โหลด/เข้าเล่นหมดอายุแล้ว กรุณาขอลิงก์ใหม่จากคลังเกม" };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: "ข้อมูลโทเคนเสียหาย" };
  }
}

// -----------------------------------------------------------------------------
// Pure-JS minimal PKZIP generator (Store method) for real downloadable Windows sample ZIPs
// -----------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createSimpleZipBuffer(entries: { name: string; content: string }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const dataBuf = Buffer.from(entry.content, "utf8");
    const crc = crc32(dataBuf);

    // Local file header (30 bytes + name)
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(0, 8); // compression = store
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0, 12); // mod date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, dataBuf);

    // Central directory header (46 bytes + name)
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}
