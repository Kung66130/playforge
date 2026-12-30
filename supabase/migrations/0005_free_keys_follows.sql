-- =============================================================================
-- Playforge — Migration 0005: Game Keys & Studio Follows
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.game_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'revoked')),
  redeemed_by UUID REFERENCES public.profiles(id),
  redeemed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.studio_follows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, seller_id)
);

CREATE INDEX IF NOT EXISTS idx_game_keys_seller ON public.game_keys (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_studio_follows_seller ON public.studio_follows (seller_id);

ALTER TABLE public.game_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY game_keys_seller_manage ON public.game_keys
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.sellers s WHERE s.id = seller_id AND s.user_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY studio_follows_own_manage ON public.studio_follows
  FOR ALL USING (user_id = auth.uid());
