// Run in a separate Node process. No external service or credentials required.
import assert from "node:assert/strict";
import net from "node:net";
import fs from "node:fs";
import ts from "typescript";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
const loadModule = createRequire(import.meta.url);
const { S3Client } = loadModule("@aws-sdk/client-s3");

// Load the project's TypeScript modules without a Next server.
loadModule.extensions[".ts"] = (mod, file) => {
  const source = fs.readFileSync(file, "utf8");
  mod._compile(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, file);
};

async function main() {
  const db = new PGlite();
  await db.exec(fs.readFileSync("../supabase/playforge-runtime.sql", "utf8") + " SET search_path=playforge;");
  const client = { query: (sql, args) => db.query(sql, args), release() {} };
  globalThis.__playforgePgPool = { ...client, connect: async () => client };
  let verdict = "stream: OK";
  const daemon = net.createServer(socket => {
    let data = Buffer.alloc(0);
    socket.on("data", chunk => {
      data = Buffer.concat([data, chunk]);
      if (data.length < 10) return;
      assert.equal(data.subarray(0, 10).toString(), "zINSTREAM\0");
      let pos = 10;
      while (pos + 4 <= data.length) {
        const len = data.readUInt32BE(pos);
        if (!len) return socket.end(verdict + "\0");
        pos += 4 + len;
      }
    });
  });
  await new Promise(resolve => daemon.listen(0, "127.0.0.1", resolve));
  try {
    Object.assign(process.env, {
      DATABASE_URL: "postgres://test.invalid", PLAYFORGE_MODE: "live",
      CLAMAV_HOST: "127.0.0.1", CLAMAV_PORT: String(daemon.address().port),
      R2_ACCOUNT_ID: "test", R2_ACCESS_KEY_ID: "test", R2_SECRET_ACCESS_KEY: "test",
      R2_QUARANTINE_BUCKET: "pending", R2_PUBLISHED_BUCKET: "approved",
    });
    const { getDb } = loadModule("../src/lib/seed.ts");
    const { withTransaction } = loadModule("../src/lib/db.ts");
    const conn = getDb();
    const write = conn.prepare("INSERT OR IGNORE INTO system_settings (key,value,updated_at) VALUES (?, ?, ?)");
    await withTransaction(conn, async () => { await write.run("a","1","today"); });
    await assert.rejects(withTransaction(conn, async () => {
      await write.run("b","2","today");
      throw Error("rollback");
    }), /rollback/);
    assert.deepEqual(await conn.prepare("SELECT key FROM system_settings").all(), [{key:"a"}]);
    const files = new Map();
    S3Client.prototype.send = async function(command) {
      const { Bucket, Key, Body, CopySource } = command.input;
      const key = Bucket + "/" + Key;
      if (Body) files.set(key, Body);
      else if (CopySource) files.set(key, files.get(decodeURIComponent(CopySource)));
      else return { Body: { transformToByteArray: async () => files.get(key) } };
    };
    const store = loadModule("../src/lib/storage.ts");
    const bytes = Buffer.alloc(150000, 65);
    const upload = () => store.saveToQuarantine(bytes,"test.html","web","game","1");
    const saved = await upload();
    assert.equal(saved.meta.scan.status, "clean");
    const key = saved.meta.storageKey;
    assert(files.has("pending/" + key));
    await store.promoteQuarantineToPublished(key);
    assert.deepEqual(await store.readStoredBuildFile("published",key), bytes);
    verdict = "stream: Test FOUND";
    assert.equal((await upload()).meta.scan.status,"infected");
    verdict = "stream: ERROR";
    assert.equal((await upload()).ok,false);
    await new Promise(resolve => daemon.close(resolve));
    assert.equal((await upload()).ok,false);
    console.log("PASS PostgreSQL commit/rollback, R2 upload/copy/read, ClamAV clean/infected/error/offline");
  } finally {
    if (daemon.listening) daemon.close();
    await db.close();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
