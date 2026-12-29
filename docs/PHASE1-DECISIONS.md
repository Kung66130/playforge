# Playforge — Phase 1 Confirmed Decisions & Implementation Blueprint

บันทึกการตัดสินใจจากเจ้าของโปรเจกต์เพื่อใช้ร่วมกับ `Playforge-Plan.md` สำหรับการพัฒนา **Phase 1 (Weeks 1–8)** แบบเต็มรูปแบบ

## 1. Confirmed Project Decisions

1. **Repository Structure (`E:\Project 2\Playforge`)**
   - `playforge-web/` — Next.js (App Router) + TypeScript + Tailwind CSS + Playwright E2E suite
   - `supabase/` — Production-ready PostgreSQL migrations (all tables from Section 06 + RLS policies + seed SQL)
   - `docs/` — Architecture notes, decisions, Phase 2 integration checklist
   - Root files — `README.md`, `.env.example`, `STATUS.md`

2. **Database & External Service Mode (Phase 1 Local Dev + Phase 2 Ready)**
   - **Local Dev Mode (Default, Zero External Accounts Needed):**
     - Local SQLite database (auto-initialized & seeded) behind a clean repository/storage abstraction layer
     - Local filesystem object storage mock (mirroring Cloudflare R2 bucket separation: `quarantine/` vs `published/`)
     - Mock ClamAV scanner (supports clean, infected, and pending scan states for testing)
     - Local session auth (cookie-based `HttpOnly` session + password hashing + account recovery flow) clearly separated from Supabase Auth adapter
     - Mock Payment Provider (supports Success, Failed, Cancelled, Delayed, Duplicate Webhook, Out-of-order, Amount/Currency mismatch, and HMAC signature verification)
     - Explicit banner/indicator separating `MOCK_MODE` from real production payments
   - **Phase 2 Ready Artifacts:**
     - Complete PostgreSQL/Supabase migration SQL (`supabase/migrations/0001_initial_schema.sql` + RLS + seed SQL)
     - Environment contract in `.env.example` with zero secrets
     - Documented adapter handoff for Supabase Auth/Postgres, Cloudflare R2/Workers, ClamAV worker, Sentry, and Thai payment provider

3. **Sample Catalog, Playable Mini-Games & Windows Builds**
   - At least **5 Thai sample games** clearly labeled as mock data (`ข้อมูลจำลอง`) from **at least 3 sample developer studios**, plus real vs mock account separation for Week 8 closed-beta metrics.
   - Includes **Game 00001 (149 THB)** with Windows v1.0 & v1.1 + Web Demo + Web Full, clearly stating platform coverage per single purchase.
   - **Real playable HTML5 Canvas mini-games** with distinct **Demo** (limited stage/time + CTA to purchase) and **Full** builds.
   - **Real downloadable Windows sample `.zip` packages** with recorded byte size, SHA-256 hash, version history, and rollback support.
   - Custom Playforge brand mark, icons, and bespoke SVG/PNG cover art & screenshots matching the dark + orange (`#111318`, `#20242C`, `#F5F6F8`, `#FF812E`) design system.

4. **Web Game Sandbox Isolation**
   - Dedicated sandboxed player route serving games inside an `<iframe sandbox="allow-scripts">` (omitting `allow-same-origin` to enforce an opaque `null` origin) with strict CSP headers.
   - Verified via Playwright E2E tests proving embedded web games cannot read store `document.cookie` or `localStorage`, and public users can open Demo builds but are blocked from Full builds.
   - Supports retry & problem reporting on load failure.
   - Production configuration ready for dedicated external game-hosting domain / Cloudflare Workers token verification.

## 2. Phase 1 Scope Checklist (Weeks 1–8 + Sections 06 & 07)

- **Week 1:** Storefront `/` + `/games/[slug]` with 5 Thai sample games (Windows + Web + Demo), verified at `390px` & `1440px` with keyboard navigation and zero horizontal overflow.
- **Week 2:** Sign up, login, logout, account recovery, player-to-seller application, RBAC API tests proving regular users cannot self-approve seller accounts.
- **Week 3:** Seller studio `/studio` (game form, pricing in satang, cover/screenshots, categories, draft vs published visibility), `/games` catalog with URL-persisted filters & clear button, cross-seller isolation tests.
- **Week 4:** Build upload pipeline separating quarantine (`pending`/`rejected`) from published builds, validating size/type/rights/AI disclosure/SHA-256/scan result, admin review queue (`/admin`) with mandatory reasons and immutable `audit_logs`.
- **Week 5:** Isolated web demo & full web game player with sandbox isolation test, public demo access vs full-game entitlement enforcement, retry & report-issue flow.
- **Week 6:** `/library` showing only entitled games, Windows re-download with short-lived signed access tokens, expiry enforcement, update history, and rollback to previous approved version.
- **Week 7:** Simulated checkout (1 game per order, idempotency key), webhook verification (HMAC signature, order ID, amount in satang, currency `THB`, event dedup), single entitlement per paid order, visiting success page without webhook grants nothing, refund workflow revoking entitlement and blocking new access links, ledger entries in integer satang with reversing entries, admin payout batch creation preventing double payouts, and finance reconciliation/CSV export.
- **Week 8 & Section 07:** Closed-beta analytics separating real vs mock accounts (views -> demo starts -> purchases -> first launches, refund rate, avg review time, net revenue per order) + **Owner Revenue & Breakeven Calculator** implementing exact satang math, contribution margin, breakeven ceil logic, non-positive margin handling, and low-price fixed-fee edge cases.
- **Verification Gate:** Run `npm run build` and `npx playwright test` end-to-end and record exact results in `STATUS.md`.
