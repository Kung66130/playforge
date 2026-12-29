-- =============================================================================
-- Playforge — Phase 3 & Phase 4 Migration (0003)
-- Adds wishlists (รายการโปรด), promotions (แคมเปญส่วนลด), and disputes (ข้อพิพาท)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS public.promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  game_id UUID REFERENCES public.games(id) ON DELETE CASCADE, -- NULL = storewide campaign
  discount_pct INTEGER NOT NULL CHECK (discount_pct >= 1 AND discount_pct <= 90),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider_dispute_ref TEXT NOT NULL,
  reason TEXT NOT NULL,
  amount_satang BIGINT NOT NULL CHECK (amount_satang > 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'won', 'lost')),
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wishlists_user ON public.wishlists (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_promotions_active ON public.promotions (is_active, starts_at, ends_at);

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;

CREATE POLICY wishlists_own_only ON public.wishlists
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY promotions_public_read ON public.promotions
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

CREATE POLICY promotions_admin_write ON public.promotions
  FOR ALL USING (public.is_admin());

CREATE POLICY disputes_admin_only ON public.disputes
  FOR ALL USING (public.is_admin());
