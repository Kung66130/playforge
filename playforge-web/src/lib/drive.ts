import {createHash, randomUUID} from "node:crypto";

const api = "https://www.googleapis.com/drive/v3/files";
const folders = {
  quarantine: process.env.PLAYFORGE_DRIVE_QUARANTINE,
  published: process.env.PLAYFORGE_DRIVE_PUBLISHED,
};
type Zone = keyof typeof folders;
export const usingDrive = () => process.env.PLAYFORGE_STORAGE === "drive";
let cached: { token: string; until: number } | undefined;

async function access() {
  if (cached && Date.now() < cached.until) return cached.token;
  const result = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: process.env.PLAYFORGE_DRIVE_REFRESH_TOKEN || "",
      grant_type: "refresh_token",
    }),
  });
  if (!result.ok) throw Error("Drive authorization failed");
  const auth = await result.json();
  cached = { token: auth.access_token, until: Date.now() + (auth.expires_in - 90) * 1000 };
  return cached.token;
}

async function request(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init, cache: "no-store", signal: AbortSignal.timeout(60000),
    headers: { ...init.headers, Authorization: "Bearer " + await access() },
  });
  if (!response.ok) throw Error("Drive HTTP " + response.status);
  return response;
}
function folder(zone: Zone) {
  const id = folders[zone];
  if (!id || !/^[\w-]+$/.test(id) || folders.published === folders.quarantine) throw Error("Invalid Drive folders");
  return id;
}
export async function driveReady() {
  try {
    await Promise.all((["quarantine","published"] as const).map(async zone => {
      const result = await (await request(api+"/"+folder(zone)+"?fields=trashed,capabilities(canAddChildren)")).json();
      if (result.trashed || !result.capabilities?.canAddChildren) throw Error("Drive folder unavailable");
    }));
    return true;
  } catch { return false; }
}
function id(key: string) {
  if (!/^drive:[\w-]+$/.test(key)) throw Error("Invalid Drive file");
  return key.slice(6);
}
export async function putDrive(bytes: Buffer, name: string, zone: Zone = "quarantine") {
  const boundary = randomUUID();
  const meta = JSON.stringify({ name, parents: [folder(zone)] });
  const body = Buffer.concat([
    Buffer.from("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/octet-stream\r\n\r\n"),
    bytes, Buffer.from("\r\n--"+boundary+"--\r\n"),
  ]);
  const response = await request("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,sha256Checksum", {
    method: "POST", headers: { "Content-Type": "multipart/related; boundary="+boundary }, body: new Uint8Array(body),
  });
  const file = await response.json();
  if (file.sha256Checksum !== createHash("sha256").update(bytes).digest("hex")) throw Error("Upload integrity mismatch");
  return "drive:"+file.id;
}
export async function promoteDrive(key: string, hash: string) {
  const url = api+"/"+id(key);
  const file = await (await request(url+"?fields=parents,sha256Checksum,trashed")).json();
  if (file.trashed || file.sha256Checksum !== hash) throw Error("Drive file changed");
  if (file.parents?.includes(folder("published"))) return;
  if (!file.parents?.includes(folder("quarantine"))) throw Error("Unexpected Drive folder");
  await request(url+"?addParents="+folder("published")+"&removeParents="+folder("quarantine"), {method:"PATCH",headers:{"Content-Type":"application/json"},body:"{}"});
}
export async function readDrive(key: string, zone: Zone, hash: string) {
  const url = api+"/"+id(key);
  const file = await (await request(url+"?fields=parents,trashed,size,sha256Checksum")).json();
  if (file.trashed || !file.parents?.includes(folder(zone)) || file.sha256Checksum !== hash || Number(file.size)>52428800) return null;
  const bytes = Buffer.from(await (await request(url+"?alt=media")).arrayBuffer());
  return createHash("sha256").update(bytes).digest("hex") === hash ? bytes : null;
}
