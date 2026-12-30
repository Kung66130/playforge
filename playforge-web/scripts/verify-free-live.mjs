import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {Client} from "pg";

const origin = process.env.PF_TEST_ORIGIN;
if (!origin || !process.env.PG_CA) throw Error("Set the test origin and database TLS certificate");
const db = new Client({ssl:{ca:process.env.PG_CA}});
const game = randomUUID();
const user = randomUUID();
const token = randomBytes(32).toString("hex");
const build = randomUUID();
const now = new Date().toISOString();
const cookie = {cookie:"pf_session="+token};
await db.connect();
await db.query("SET search_path=playforge");
try {
  const paid = (await db.query("SELECT id FROM games WHERE status='published' AND price_satang>0 LIMIT 1")).rows[0].id;
  await db.query("INSERT INTO profiles(id,email,password_hash,display_name,is_mock,created_at,updated_at) VALUES($1,$2,'disabled','Smoke test',1,$3,$3)",[user,user+"@example.invalid",now]);
  await db.query("INSERT INTO sessions(token,user_id,created_at,expires_at) VALUES($1,$2,$3,$4)",[token,user,now,new Date(Date.now()+600000).toISOString()]);
  await db.query(`INSERT INTO games(id,game_code,seller_id,slug,title,category,description,price_satang,status,is_mock,created_at,updated_at)
    SELECT $1,$1,seller_id,$1,'Smoke test','test','test',0,'published',1,$2,$2 FROM games WHERE id=$3`,[game,now,paid]);
  const claim = (id,headers={}) => fetch(origin+"/api/games/"+id+"/claim",{method:"POST",headers});
  assert.equal((await claim(game)).status,401);
  assert.equal((await claim(paid,cookie)).status,409);
  assert.equal((await claim(game,cookie)).status,409);
  await db.query(`INSERT INTO builds(id,game_id,version,platform,build_type,storage_zone,storage_key,file_name,file_size_bytes,sha256_hash,mime_type,scan_status,review_status,is_active,created_at)
    SELECT $1,$2,version,platform,'full','published',storage_key,file_name,file_size_bytes,sha256_hash,mime_type,'clean','approved',1,$3
    FROM builds WHERE platform='web' AND scan_status='clean' AND review_status='approved' AND storage_zone='published' LIMIT 1`,[build,game,now]);
  const results = await Promise.all([claim(game,cookie),claim(game,cookie)]);
  assert.deepEqual(results.map(r=>r.status),[200,200]);
  const totals = await db.query(`SELECT count(*)::int AS claims, sum(o.total_satang)::int AS total,
      count(p.id)::int AS payments FROM entitlements e JOIN orders o ON o.id=e.order_id
      LEFT JOIN payments p ON p.order_id=o.id WHERE e.user_id=$1 AND e.game_id=$2`,[user,game]);
  assert.deepEqual(totals.rows,[{claims:1,total:0,payments:0}]);
  const library = await (await fetch(origin+"/api/library",{headers:cookie})).json();
  assert(library.items.some(item=>item.gameId===game || item.game_id===game || item.id===game));
  const access = await fetch(origin+"/api/builds/"+build+"/access",{method:"POST",headers:cookie});
  assert.equal(access.status,200);
  const stream = await fetch(origin+(await access.json()).accessUrl);
  assert.equal(stream.status,200);
  console.log("PASS guest blocked, paid blocked, unscanned blocked, free claim idempotent, library and full game playable");
} finally {
  await db.query("BEGIN");
  try {
    await db.query("DELETE FROM telemetry_events WHERE game_id=$1",[game]);
    await db.query("DELETE FROM entitlements WHERE user_id=$1",[user]);
    await db.query("DELETE FROM orders WHERE buyer_id=$1",[user]);
    await db.query("DELETE FROM games WHERE id=$1",[game]);
    await db.query("DELETE FROM profiles WHERE id=$1",[user]);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally { await db.end(); }
}
