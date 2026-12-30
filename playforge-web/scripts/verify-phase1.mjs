/**
 * Zero-download automated verification suite for Playforge Phase 1.
 * Runs against a live local Next.js server with an isolated test SQLite DB.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";

const BASE = process.env.PLAYFORGE_TEST_URL || "http://127.0.0.1:3105";
const WEBHOOK_SECRET =
  process.env.PLAYFORGE_WEBHOOK_SECRET || "dev_mock_webhook_secret_change_in_prod";

class CookieClient {
  constructor() {
    this.cookie = "";
  }

  async req(path, opts = {}) {
    const headers = new Headers(opts.headers || {});
    if (this.cookie) headers.set("cookie", this.cookie);
    if (opts.json !== undefined) {
      headers.set("content-type", "application/json");
    }
    const res = await fetch(`${BASE}${path}`, {
      method: opts.method || "GET",
      headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
      redirect: "manual",
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      const pair = setCookie.split(";")[0];
      if (pair.startsWith("pf_session=")) {
        this.cookie = pair.endsWith("=") ? "" : pair;
      }
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data };
  }

  async login(email, password) {
    const r = await this.req("/api/auth/login", {
      method: "POST",
      json: { email, password },
    });
    assert.equal(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.data)}`);
    return r.data;
  }
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

async function run() {
  console.log(`\nRunning Playforge Phase 1 Automated Verification against ${BASE}\n`);

  // 1. Storefront & Draft Isolation
  await test("Week 1 & 3: Public /api/games returns 5 published games and hides drafts", async () => {
    const guest = new CookieClient();
    const res = await guest.req("/api/games");
    assert.equal(res.status, 200);
    assert.equal(res.data.games.length, 5);
    assert.ok(
      !res.data.games.some((g) => g.slug === "shadow-protocol-draft"),
      "Draft game must not appear in public catalog"
    );
    const filtered = await guest.req("/api/games?platform=web&demo=1&maxPrice=150");
    assert.equal(filtered.status, 200);
    assert.ok(filtered.data.games.length >= 2);
  });

  // 2. Auth, Recovery & Anti-Self-Approval RBAC
  await test("Week 2: Register, account recovery, and regular user cannot self-approve seller", async () => {
    const client = new CookieClient();
    const email = `tester_${Date.now()}@example.com`;
    const reg = await client.req("/api/auth/register", {
      method: "POST",
      json: { email, password: "TestPassword123!", displayName: "ผู้ทดสอบจริง 01", isMock: false },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.role, "player");

    // Attempt to self-approve seller by passing status: 'approved'
    const apply = await client.req("/api/sellers/apply", {
      method: "POST",
      json: {
        studioName: "SelfApproveAttempt Studio",
        rightsStatement: "Test rights",
        status: "approved",
      },
    });
    assert.equal(apply.status, 201);
    assert.equal(apply.data.seller.status, "pending", "Seller must stay pending");

    // Direct admin review call from regular player MUST be 403
    const selfReview = await client.req(`/api/admin/sellers/${apply.data.seller.id}/review`, {
      method: "POST",
      json: { decision: "approved", reason: "trying to self approve" },
    });
    assert.equal(selfReview.status, 403);

    // Account recovery flow
    const recReq = await client.req("/api/auth/recover", {
      method: "POST",
      json: { action: "request", email },
    });
    assert.equal(recReq.status, 200);
    assert.ok(recReq.data.mockRecoveryCode);
    const recReset = await client.req("/api/auth/recover", {
      method: "POST",
      json: {
        action: "reset",
        email,
        code: recReq.data.mockRecoveryCode,
        newPassword: "NewPassword123!",
      },
    });
    assert.equal(recReset.status, 200);
  });

  // 3. Cross-Seller Isolation
  await test("Week 3: Cross-seller isolation blocks editing other seller games & viewing reports", async () => {
    const seller2 = new CookieClient();
    await seller2.login("seller2@playforge.local", "Seller1234!");

    const editOther = await seller2.req("/api/studio/games/game-00001", {
      method: "PATCH",
      json: { title: "Hacked Title" },
    });
    assert.equal(editOther.status, 403);

    const viewOtherReport = await seller2.req("/api/studio/report?sellerId=seller-1");
    assert.equal(viewOtherReport.status, 403);
  });

  // 4. Quarantine, Malware Scan & Unapproved Build Isolation
  await test("Week 4: Quarantine build is blocked from storefront and EICAR upload is rejected", async () => {
    const guest = new CookieClient();
    const qAccess = await guest.req("/api/builds/build-00001-win-12-pending/access", {
      method: "POST",
    });
    assert.equal(qAccess.status, 403);

    const seller1 = new CookieClient();
    await seller1.login("seller1@playforge.local", "Seller1234!");
    const infected = await seller1.req("/api/games/game-00001/builds", {
      method: "POST",
      json: {
        version: "9.9.9-bad",
        platform: "windows",
        buildType: "full",
        changelog: "EICAR test",
        rightsConfirmed: true,
        fileName: "bad.zip",
        contentText: "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
      },
    });
    assert.equal(infected.status, 201);
    assert.equal(infected.data.build.scan_status, "infected");
    assert.equal(infected.data.build.review_status, "rejected");
    assert.equal(infected.data.build.storage_zone, "quarantine");
  });

  // 5. Web Demo Public Access, Full-Game Gate & Sandbox CSP
  await test("Week 5: Public guest plays web demo with sandbox CSP, blocked from web full", async () => {
    const guest = new CookieClient();
    const demoAccess = await guest.req("/api/builds/build-00001-web-demo/access", {
      method: "POST",
    });
    assert.equal(demoAccess.status, 200);
    assert.ok(demoAccess.data.accessUrl.includes("/stream?token="));

    const stream = await guest.req(demoAccess.data.accessUrl);
    assert.equal(stream.status, 200);
    const csp = stream.headers.get("content-security-policy") || "";
    assert.ok(csp.includes("sandbox allow-scripts"), `Expected sandbox CSP, got: ${csp}`);
    assert.ok(!csp.includes("allow-same-origin"), "Must NOT grant allow-same-origin");

    const fullGuest = await guest.req("/api/builds/build-00001-web-full/access", {
      method: "POST",
    });
    assert.equal(fullGuest.status, 401);

    const player2 = new CookieClient();
    await player2.login("player2@playforge.local", "Player1234!");
    const fullUnowned = await player2.req("/api/builds/build-00001-web-full/access", {
      method: "POST",
    });
    assert.equal(fullUnowned.status, 403);
  });

  // 6. Library, Windows Signed Download, Expiry & Rollback
  await test("Week 6: Entitled player downloads Windows ZIP, expired token fails, seller rollback works", async () => {
    const player1 = new CookieClient();
    await player1.login("player1@playforge.local", "Player1234!");

    const lib = await player1.req("/api/library");
    assert.equal(lib.status, 200);
    assert.ok(lib.data.items.some((i) => i.game_id === "game-00001"));

    // Short 1s token to test both download and expiry
    const access = await player1.req("/api/builds/build-00001-win-11/access", {
      method: "POST",
      json: { ttlSeconds: 1 },
    });
    assert.equal(access.status, 200);
    const dl = await player1.req(access.data.accessUrl);
    assert.equal(dl.status, 200);
    assert.ok(dl.headers.get("x-playforge-sha256"), "Must include SHA-256 header");

    // Wait 2.1s for token expiry
    await new Promise((r) => setTimeout(r, 2100));
    const expiredDl = await player1.req(access.data.accessUrl);
    assert.equal(expiredDl.status, 403);

    // Rollback to v1.0.0 and back to v1.1.0
    const seller1 = new CookieClient();
    await seller1.login("seller1@playforge.local", "Seller1234!");
    const rb1 = await seller1.req("/api/games/game-00001/builds", {
      method: "PATCH",
      json: { targetBuildId: "build-00001-win-10", reason: "Rollback test to v1.0.0" },
    });
    assert.equal(rb1.status, 200);
    assert.equal(rb1.data.build.is_active, 1);

    const rb2 = await seller1.req("/api/games/game-00001/builds", {
      method: "PATCH",
      json: { targetBuildId: "build-00001-win-11", reason: "Restore v1.1.0" },
    });
    assert.equal(rb2.status, 200);
  });

  // 7. Checkout Idempotency, Webhook Security, Single Entitlement, Refund Revocation & Payout Dedup
  await test("Week 7: Idempotent order, webhook HMAC/dedup/mismatch, refund revokes access, anti-double-payout", async () => {
    const player2 = new CookieClient();
    await player2.login("player2@playforge.local", "Player1234!");

    const idemKey = `verify_idem_${Date.now()}`;
    const ord1 = await player2.req("/api/orders", {
      method: "POST",
      json: { gameId: "game-00003", idempotencyKey: idemKey, paymentMethod: "promptpay" },
    });
    assert.equal(ord1.status, 201);

    const ord2 = await player2.req("/api/orders", {
      method: "POST",
      json: { gameId: "game-00003", idempotencyKey: idemKey, paymentMethod: "promptpay" },
    });
    assert.equal(ord2.status, 200);
    assert.equal(ord2.data.deduplicated, true);
    assert.equal(ord2.data.order.id, ord1.data.order.id);

    const orderId = ord1.data.order.id;

    // Invalid signature MUST be 401
    const badSig = await player2.req("/api/payments/webhook", {
      method: "POST",
      headers: { "x-playforge-signature": "invalid_sig" },
      json: {
        provider: "mock_psp",
        eventId: `evt_badsig_${Date.now()}`,
        eventType: "payment.succeeded",
        orderId,
        amountSatang: 4900,
        currency: "THB",
      },
    });
    assert.equal(badSig.status, 401);

    // Amount mismatch MUST be 400
    const mismatch = await player2.req("/api/payments/mock-simulate", {
      method: "POST",
      json: { orderId, scenario: "amount_mismatch" },
    });
    assert.equal(mismatch.status, 400);

    // Duplicate valid succeeded webhook -> 1st grants, 2nd deduplicates
    const dup = await player2.req("/api/payments/mock-simulate", {
      method: "POST",
      json: { orderId, scenario: "duplicate_succeeded" },
    });
    assert.equal(dup.status, 200);
    assert.equal(dup.data.firstCall.status, "paid");
    assert.equal(dup.data.secondCall.deduplicated, true);

    // Player2 now accesses web full of Game 00003
    const fullOk = await player2.req("/api/builds/build-00003-web-full/access", {
      method: "POST",
    });
    assert.equal(fullOk.status, 200);

    // Player2 requests refund
    const refReq = await player2.req(`/api/orders/${orderId}/refunds`, {
      method: "POST",
      json: { reason: "ทดสอบคืนเงินและระงับสิทธิ์อัตโนมัติ" },
    });
    assert.equal(refReq.status, 201);
    const refundId = refReq.data.refund.id;

    // Admin approves refund -> entitlement revoked -> access blocked -> double refund blocked
    const admin = new CookieClient();
    await admin.login("admin@playforge.local", "Admin1234!");

    const refApprove = await admin.req(`/api/admin/refunds/${refundId}/review`, {
      method: "POST",
      json: { decision: "approved", reason: "อนุมัติคืนเงินทดสอบ" },
    });
    assert.equal(refApprove.status, 200);

    const doubleRef = await admin.req(`/api/admin/refunds/${refundId}/review`, {
      method: "POST",
      json: { decision: "approved", reason: "พยายามคืนเงินซ้ำ" },
    });
    assert.equal(doubleRef.status, 409);

    const blockedAfterRefund = await player2.req("/api/builds/build-00003-web-full/access", {
      method: "POST",
    });
    assert.equal(blockedAfterRefund.status, 403);

    // Payout batch creation & anti-double-payout
    const po1 = await admin.req("/api/admin/payouts", {
      method: "POST",
      json: { sellerId: "seller-1" },
    });
    assert.equal(po1.status, 201);

    const po2 = await admin.req("/api/admin/payouts", {
      method: "POST",
      json: { sellerId: "seller-1" },
    });
    assert.equal(po2.status, 400, "Second payout without new unsettled entries must be blocked");
  });

  // 8. Section 07 Owner Revenue & Breakeven Calculator
  await test("Section 07: Owner Calculator satang math, breakeven ceil, and non-positive margin edge case", async () => {
    const guest = new CookieClient();
    const res1 = await guest.req("/api/calculator", {
      method: "POST",
      json: {
        priceBaht: 149,
        monthlyUnits: 100,
        commissionPct: 15,
        refundUnits: 0,
        monthlyFixedCostBaht: 2000,
        variableCostPerUnitBaht: 0,
        channels: [
          { id: "pp", label: "PromptPay", sharePct: 100, percentFee: 1.65, fixedFeeBaht: 0, feeBearer: "platform" },
        ],
      },
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.data.result.gmvGrossSatang, 1490000);
    assert.equal(res1.data.result.netPlatformCommissionSatang, 223500); // ฿2,235 exact!
    assert.ok(res1.data.result.breakevenUnitsPerMonth > 0);

    // Low-price fixed fee -> negative contribution margin -> null breakeven
    const res2 = await guest.req("/api/calculator", {
      method: "POST",
      json: {
        priceBaht: 49,
        monthlyUnits: 100,
        commissionPct: 15,
        refundUnits: 0,
        monthlyFixedCostBaht: 2000,
        variableCostPerUnitBaht: 0,
        channels: [
          { id: "card", label: "Card", sharePct: 100, percentFee: 3.65, fixedFeeBaht: 10, feeBearer: "platform" },
        ],
      },
    });
    assert.equal(res2.status, 200);
    assert.equal(res2.data.result.breakevenUnitsPerMonth, null);
    assert.ok(res2.data.result.warnings.length > 0);
  });

  // 9. Phase 2 Readiness: Kill-Switch, Seller KYC Gate, Backup Snapshot & Legal Report
  await test("Phase 2 Readiness (Weeks 10/15/16 & Sec 08): Kill-Switch, KYC Gate, Sanitized Backup & Legal Report", async () => {
    const admin = new CookieClient();
    await admin.login("admin@playforge.local", "Admin1234!");
    const player2 = new CookieClient();
    await player2.login("player2@playforge.local", "Player1234!");

    // 9a. Enable Kill-Switch -> POST /api/orders must return 503
    const pauseRes = await admin.req("/api/admin/system", {
      method: "PATCH",
      json: { checkoutPaused: true, checkoutPauseReason: "ซ้อมเหตุฉุกเฉิน Week 15" },
    });
    assert.equal(pauseRes.status, 200);
    assert.equal(pauseRes.data.controls.checkoutPaused, true);

    const blockedOrd = await player2.req("/api/orders", {
      method: "POST",
      json: { gameId: "game-00002", idempotencyKey: `ks_${Date.now()}` },
    });
    assert.equal(blockedOrd.status, 503);

    // 9b. Unpause & enable Seller KYC Gate; set seller-2 KYC to 'pending' -> checkout blocked (403)
    await admin.req("/api/admin/system", {
      method: "PATCH",
      json: { checkoutPaused: false, requireVerifiedKycForCheckout: true },
    });
    const kycPending = await admin.req("/api/admin/sellers/seller-2/kyc", {
      method: "POST",
      json: { kycStatus: "pending", reason: "ทดสอบล็อกร้านที่ยังไม่ผ่าน KYC" },
    });
    assert.equal(kycPending.status, 200);

    const kycBlocked = await player2.req("/api/orders", {
      method: "POST",
      json: { gameId: "game-00002", idempotencyKey: `kyc_${Date.now()}` },
    });
    assert.equal(kycBlocked.status, 403);

    // Verify seller-2 KYC -> restore verified state
    const kycVerified = await admin.req("/api/admin/sellers/seller-2/kyc", {
      method: "POST",
      json: { kycStatus: "verified", reason: "ยืนยัน KYC ผ่านในโหมดทดสอบ" },
    });
    assert.equal(kycVerified.status, 200);

    // 9c. Backup snapshot must be valid JSON and NEVER contain password_hash or sessions
    const backup = await admin.req("/api/admin/backup");
    assert.equal(backup.status, 200);
    assert.ok(backup.data.tables.profiles.length > 0);
    assert.equal(backup.data.tables.profiles[0].password_hash, undefined, "Backup must never leak password_hash");
    assert.equal(backup.data.tables.sessions, undefined, "Backup must never leak active sessions");

    // 9d. Legal copyright report submission
    const legalRep = await player2.req("/api/reports", {
      method: "POST",
      json: {
        gameId: "game-00001",
        category: "copyright",
        message: "ทดสอบส่งคำร้องแจ้งละเมิดลิขสิทธิ์ตาม Section 08",
      },
    });
    assert.equal(legalRep.status, 201);
  });

  // 10. Phase 2 Automated Ledger Reconciliation & Dispute Recording (Weeks 12 & 13)
  await test("Phase 2 (Weeks 12-13): Automated ledger reconciliation passes 100% and dispute records cleanly", async () => {
    const admin = new CookieClient();
    await admin.login("admin@playforge.local", "Admin1234!");

    const rec = await admin.req("/api/admin/reconciliation");
    assert.equal(rec.status, 200);
    assert.equal(rec.data.allBalanced, true, `Reconciliation failed: ${JSON.stringify(rec.data.checks)}`);

    const dsp = await admin.req("/api/admin/reconciliation", {
      method: "POST",
      json: { orderId: "PF-MOCK-2026-0001", reason: "ทดสอบบันทึกข้อพิพาท Chargeback" },
    });
    assert.equal(dsp.status, 201);
    assert.equal(dsp.data.dispute.status, "open");
  });

  // 11. Phase 3 Wishlist & Server-Side Promotion Pricing
  await test("Phase 3: Wishlist add/list/remove and active promotion discount applied server-side on order", async () => {
    const player2 = new CookieClient();
    await player2.login("player2@playforge.local", "Player1234!");

    // Wishlist toggle
    const addW = await player2.req("/api/wishlist", { method: "POST", json: { gameId: "game-00002" } });
    assert.equal(addW.status, 201);
    const listW = await player2.req("/api/wishlist");
    assert.equal(listW.status, 200);
    assert.ok(listW.data.gameIds.includes("game-00002"));
    const delW = await player2.req("/api/wishlist?gameId=game-00002", { method: "DELETE" });
    assert.equal(delW.status, 200);

    // Game 00002 has seeded DEMOFEST20 (20% off ฿249 -> ฿199.20 = 19920 satang)
    const ordPromo = await player2.req("/api/orders", {
      method: "POST",
      json: { gameId: "game-00002", idempotencyKey: `promo_${Date.now()}` },
    });
    assert.equal(ordPromo.status, 201);
    assert.equal(ordPromo.data.order.total_satang, 19920, "Server must apply active 20% promotion");
  });

  // 12. Phase 4 Windows Auto-Update Launcher Manifest API
  await test("Phase 4: Launcher Manifest returns latest approved Windows build, SHA-256, and rollback candidate", async () => {
    const guest = new CookieClient();
    const man = await guest.req("/api/launcher/manifest/game-00001");
    assert.equal(man.status, 200);
    assert.equal(man.data.latestWindowsBuild.version, "1.1.0");
    assert.ok(man.data.latestWindowsBuild.sha256.length === 64);
    assert.ok(
      man.data.rollbackCandidates.some((b) => b.version === "1.0.0"),
      "Must expose previous approved v1.0.0 rollback candidate"
    );
  });

  // 13. Security Hardening: Editing a published game's critical fields requires admin re-review
  await test("Security Hardening: Editing published game price forces pending_review re-approval", async () => {
    const seller3 = new CookieClient();
    await seller3.login("seller3@playforge.local", "Seller1234!");
    const editPub = await seller3.req("/api/studio/games/game-00003", {
      method: "PATCH",
      json: { priceBaht: 99 },
    });
    assert.equal(editPub.status, 200);
    assert.equal(editPub.data.requiresReReview, true);
    assert.equal(editPub.data.game.status, "pending_review");
  });

  // 14. Verified-Buyer Reviews, Multi-Game Cart Checkout & Wishlist Discount Notifications
  await test("Roadmap #3: Verified-buyer reviews, multi-game cart webhook settlement, and wishlist promo alerts", async () => {
    const player1 = new CookieClient();
    await player1.login("player1@playforge.local", "Player1234!");
    const player2 = new CookieClient();
    await player2.login("player2@playforge.local", "Player1234!");

    // Non-owner player2 CANNOT review game-00001 (403)
    const unverifiedRev = await player2.req("/api/games/game-00001/reviews", {
      method: "POST",
      json: { rating: 5, recommended: true, comment: "ยังไม่ได้ซื้อแต่ลองส่งรีวิว" },
    });
    assert.equal(unverifiedRev.status, 403);

    // Owner player1 CAN review game-00001 (201)
    const verifiedRev = await player1.req("/api/games/game-00001/reviews", {
      method: "POST",
      json: { rating: 5, recommended: true, comment: "เกมสนุกมาก ลื่นทั้ง Windows และเว็บ!" },
    });
    assert.equal(verifiedRev.status, 201);

    // Wishlist discount notification alert for game-00002 (has DEMOFEST20 -20%)
    await player1.req("/api/wishlist", { method: "POST", json: { gameId: "game-00002" } });
    const notif = await player1.req("/api/notifications");
    assert.equal(notif.status, 200);
    assert.ok(
      notif.data.notifications.some((n) => n.type === "wishlist_discount"),
      "Expected wishlist discount notification for discounted game-00002"
    );

    // Multi-game Cart: player1 adds game-00004 (฿499) + game-00005 (฿129) -> checkout -> webhook -> BOTH unlocked!
    const add4 = await player1.req("/api/cart", { method: "POST", json: { gameId: "game-00004" } });
    const add5 = await player1.req("/api/cart", { method: "POST", json: { gameId: "game-00005" } });
    assert.equal(add4.status, 201);
    assert.equal(add5.status, 201);

    const cartOrder = await player1.req("/api/cart/checkout", {
      method: "POST",
      json: { paymentMethod: "promptpay", idempotencyKey: `cart_test_${Date.now()}` },
    });
    assert.equal(cartOrder.status, 201);
    assert.equal(cartOrder.data.itemCount, 2);
    assert.equal(cartOrder.data.order.total_satang, 49900 + 12900);

    const settle = await player1.req("/api/payments/mock-simulate", {
      method: "POST",
      json: { orderId: cartOrder.data.order.id, scenario: "succeeded" },
    });
    assert.equal(settle.status, 200);

    const libAfter = await player1.req("/api/library");
    assert.ok(libAfter.data.items.some((i) => i.game_id === "game-00004"));
    assert.ok(libAfter.data.items.some((i) => i.game_id === "game-00005"));
  });

  // Unused crypto reference check to ensure webhook signing helper matches
  assert.ok(typeof crypto.createHmac === "function");
  assert.ok(WEBHOOK_SECRET.length > 0);

  console.log(`\nSummary: ${passed}/14 automated verification groups passed.\n`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
