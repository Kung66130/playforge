-- =============================================================================
-- Playforge — Phase 2 Readiness Migration (0002)
-- Adds system_settings (Kill-Switch, Daily GMV Cap, KYC Gate, Emergency Contact)
-- and copyright/appeal report category support.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.system_settings (key, value) VALUES
  ('checkout_paused', '0'),
  ('checkout_pause_reason', ''),
  ('daily_gmv_cap_satang', '5000000'),
  ('require_verified_kyc_for_checkout', '0'),
  ('emergency_contact', 'incident@playforge.local (ช่องทางฉุกเฉิน Phase 1/2)')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY system_settings_admin_manage ON public.system_settings
  FOR ALL USING (public.is_admin());

-- Allow 'appeal' category on issue_reports for Section 08 takedown appeals
ALTER TABLE public.issue_reports DROP CONSTRAINT IF EXISTS issue_reports_category_check;
ALTER TABLE public.issue_reports
  ADD CONSTRAINT issue_reports_category_check
  CHECK (category IN ('web_load_error', 'download_error', 'content_report', 'copyright', 'appeal', 'other'));
