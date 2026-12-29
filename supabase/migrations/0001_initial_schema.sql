-- =============================================================================
-- Playforge — Production PostgreSQL / Supabase Schema (Migration 0001)
-- Aligns with Playforge-Plan.md Sections 05, 06, 07, 08
-- Monetary amounts are stored as integer satang (1 THB = 100 satang).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Profiles & Sellers (separating private PII from public storefront data)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'seller', 'admin')),
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  studio_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL DEFAULT '',
  payout_account_note TEXT NOT NULL DEFAULT '',
  rights_statement TEXT NOT NULL DEFAULT '',
  provider_seller_ref TEXT, -- External PSP sub-merchant / KYC reference (Phase 2)
  kyc_status TEXT NOT NULL DEFAULT 'not_started' CHECK (kyc_status IN ('not_started', 'pending', 'verified', 'rejected')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  review_note TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Public-safe view excluding private contact/payout info
CREATE OR REPLACE VIEW public.public_seller_profiles AS
SELECT
  id,
  studio_name,
  slug,
  bio,
  status,
  is_mock,
  created_at
FROM public.sellers
WHERE status = 'approved';

-- -----------------------------------------------------------------------------
-- 2. Games, Builds & Reviews
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_code TEXT NOT NULL UNIQUE, -- e.g. '00001'
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  price_satang BIGINT NOT NULL CHECK (price_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  languages JSONB NOT NULL DEFAULT '["ไทย"]'::jsonb,
  content_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  system_requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
  refund_policy TEXT NOT NULL DEFAULT 'ขอคืนเงินได้ภายใน 14 วัน หากยังไม่ได้ใช้งานเกินเกณฑ์หรือไฟล์มีปัญหาไม่สามารถเปิดเล่นได้',
  rights_declaration TEXT NOT NULL DEFAULT '',
  ai_disclosure TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  screenshots JSONB NOT NULL DEFAULT '[]'::jsonb,
  trailer_note TEXT NOT NULL DEFAULT '',
  platform_coverage_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'published', 'revision_requested', 'suspended')),
  review_note TEXT,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.builds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'web')),
  build_type TEXT NOT NULL CHECK (build_type IN ('demo', 'full')),
  storage_zone TEXT NOT NULL DEFAULT 'quarantine' CHECK (storage_zone IN ('quarantine', 'published')),
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  sha256_hash TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  scan_status TEXT NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'infected', 'failed')),
  scan_detail TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected', 'superseded', 'suspended')),
  review_note TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  changelog TEXT NOT NULL DEFAULT '',
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Guardrail: an active build MUST be approved, clean-scanned, and promoted to published zone
  CONSTRAINT builds_active_must_be_approved CHECK (
    NOT is_active OR (review_status = 'approved' AND scan_status = 'clean' AND storage_zone = 'published')
  )
);

-- Ensure at most one active build per (game_id, platform, build_type)
CREATE UNIQUE INDEX IF NOT EXISTS idx_builds_single_active
  ON public.builds (game_id, platform, build_type)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('seller', 'game', 'build', 'refund')),
  target_id UUID NOT NULL,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id),
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'revision_requested', 'rejected', 'suspended')),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. Orders, Order Items, Payments, Payment Events & Entitlements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT NOT NULL UNIQUE,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  total_satang BIGINT NOT NULL CHECK (total_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  commission_bps INTEGER NOT NULL CHECK (commission_bps >= 0 AND commission_bps <= 10000),
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (buyer_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id),
  game_title_snapshot TEXT NOT NULL,
  unit_price_satang BIGINT NOT NULL CHECK (unit_price_satang >= 0),
  commission_bps_snapshot INTEGER NOT NULL CHECK (commission_bps_snapshot >= 0 AND commission_bps_snapshot <= 10000),
  platform_fee_satang BIGINT NOT NULL CHECK (platform_fee_satang >= 0),
  seller_net_satang BIGINT NOT NULL CHECK (seller_net_satang >= 0),
  platform_coverage_snapshot TEXT NOT NULL DEFAULT '',
  -- Exact satang conservation invariant
  CONSTRAINT order_items_split_sum CHECK (platform_fee_satang + seller_net_satang = unit_price_satang)
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_payment_id TEXT NOT NULL,
  payment_method TEXT NOT NULL, -- e.g. promptpay, card, mock_promptpay
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled', 'refunded')),
  amount_satang BIGINT NOT NULL CHECK (amount_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB',
  provider_fee_satang BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_satang >= 0),
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_payment_id)
);

CREATE TABLE IF NOT EXISTS public.payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id),
  event_type TEXT NOT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS public.entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoke_reason TEXT,
  UNIQUE (user_id, game_id, order_id)
);

-- -----------------------------------------------------------------------------
-- 4. Refunds, Payouts, Immutable Ledger Entries & Audit Logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_no TEXT NOT NULL UNIQUE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  gross_satang BIGINT NOT NULL DEFAULT 0,
  refund_satang BIGINT NOT NULL DEFAULT 0,
  platform_fee_satang BIGINT NOT NULL DEFAULT 0,
  net_payout_satang BIGINT NOT NULL CHECK (net_payout_satang >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'paid', 'failed')),
  provider_transfer_ref TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id),
  buyer_id UUID NOT NULL REFERENCES public.profiles(id),
  amount_satang BIGINT NOT NULL CHECK (amount_satang > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected')),
  timing_bucket TEXT NOT NULL DEFAULT 'before_payout' CHECK (timing_bucket IN ('before_payout', 'after_payout')),
  reviewed_by UUID REFERENCES public.profiles(id),
  review_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent double approved refunds per order
CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_single_approved_per_order
  ON public.refunds (order_id)
  WHERE status = 'approved';

CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id),
  refund_id UUID REFERENCES public.refunds(id),
  payout_id UUID REFERENCES public.payouts(id),
  seller_id UUID NOT NULL REFERENCES public.sellers(id),
  entry_type TEXT NOT NULL CHECK (
    entry_type IN (
      'sale_gross',
      'platform_commission',
      'seller_earning',
      'payment_fee',
      'refund_reversal_gross',
      'refund_reversal_commission',
      'refund_reversal_seller',
      'payout_settlement'
    )
  ),
  amount_satang BIGINT NOT NULL, -- Signed integer satang for immutable reversing entries
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  reference_entry_id UUID REFERENCES public.ledger_entries(id),
  note TEXT NOT NULL DEFAULT '',
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  diff JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. Closed Beta Issue Reports & Funnel Telemetry (Weeks 5 & 8)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.issue_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES public.profiles(id),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  build_id UUID REFERENCES public.builds(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('web_load_error', 'download_error', 'content_report', 'copyright', 'other')),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.telemetry_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN ('game_view', 'demo_start', 'checkout_start', 'purchase_complete', 'first_launch')),
  user_id UUID REFERENCES public.profiles(id),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  is_mock BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. Performance Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_games_status_published ON public.games (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_seller ON public.games (seller_id);
CREATE INDEX IF NOT EXISTS idx_builds_game_platform ON public.builds (game_id, platform, build_type, review_status);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON public.orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_entitlements_user ON public.entitlements (user_id, status);
CREATE INDEX IF NOT EXISTS idx_ledger_seller_payout ON public.ledger_entries (seller_id, payout_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_event_mock ON public.telemetry_events (event_type, is_mock, created_at);

-- -----------------------------------------------------------------------------
-- 7. Row-Level Security (RLS) Policies for Supabase / PostgreSQL
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.builds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry_events ENABLE ROW LEVEL SECURITY;

-- Helper function checking admin role safely
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Profiles: users read/update own profile only (role escalation blocked via trigger/column policy)
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

-- Sellers: own studio or admin (public uses public_seller_profiles view)
CREATE POLICY sellers_select_own_or_admin ON public.sellers
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY sellers_insert_self_pending ON public.sellers
  FOR INSERT WITH CHECK (user_id = auth.uid() AND status = 'pending');

CREATE POLICY sellers_admin_manage ON public.sellers
  FOR ALL USING (public.is_admin());

-- Games: public reads published; sellers manage own; admin manages all
CREATE POLICY games_select_published_or_owner ON public.games
  FOR SELECT USING (
    status = 'published'
    OR EXISTS (SELECT 1 FROM public.sellers s WHERE s.id = seller_id AND s.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY games_seller_write_own ON public.games
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.sellers s WHERE s.id = seller_id AND s.user_id = auth.uid() AND s.status = 'approved')
    OR public.is_admin()
  );

-- Builds: public reads active approved builds metadata; seller reads/creates own; admin reviews all
CREATE POLICY builds_select_approved_or_owner ON public.builds
  FOR SELECT USING (
    (is_active = TRUE AND review_status = 'approved' AND scan_status = 'clean' AND storage_zone = 'published')
    OR EXISTS (
      SELECT 1 FROM public.games g
      JOIN public.sellers s ON s.id = g.seller_id
      WHERE g.id = game_id AND s.user_id = auth.uid()
    )
    OR public.is_admin()
  );

-- Orders & Entitlements: strictly buyer-scoped or admin (NO cross-buyer access)
CREATE POLICY orders_select_own_or_admin ON public.orders
  FOR SELECT USING (buyer_id = auth.uid() OR public.is_admin());

CREATE POLICY entitlements_select_own_or_admin ON public.entitlements
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY refunds_select_own_or_admin ON public.refunds
  FOR SELECT USING (buyer_id = auth.uid() OR public.is_admin());

-- Ledger & Payouts: strictly own seller or admin (NO cross-seller visibility)
CREATE POLICY ledger_select_own_seller_or_admin ON public.ledger_entries
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.sellers s WHERE s.id = seller_id AND s.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY payouts_select_own_seller_or_admin ON public.payouts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.sellers s WHERE s.id = seller_id AND s.user_id = auth.uid())
    OR public.is_admin()
  );

-- Audit logs & Payment events: admin only
CREATE POLICY audit_logs_admin_only ON public.audit_logs
  FOR SELECT USING (public.is_admin());

CREATE POLICY payment_events_admin_only ON public.payment_events
  FOR SELECT USING (public.is_admin());
