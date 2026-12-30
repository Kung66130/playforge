-- =============================================================================
-- Playforge — Migration 0004: Verified-Buyer Reviews & Multi-Game Shopping Cart
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.game_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  recommended BOOLEAN NOT NULL DEFAULT TRUE,
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_game_reviews_game ON public.game_reviews (game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cart_items_user ON public.cart_items (user_id, created_at DESC);

ALTER TABLE public.game_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY game_reviews_public_read ON public.game_reviews FOR SELECT USING (TRUE);
CREATE POLICY game_reviews_owner_write ON public.game_reviews
  FOR ALL USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.entitlements e
      WHERE e.user_id = auth.uid() AND e.game_id = game_reviews.game_id AND e.status = 'active'
    )
  );

CREATE POLICY cart_items_own_only ON public.cart_items
  FOR ALL USING (user_id = auth.uid());
