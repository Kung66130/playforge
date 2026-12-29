export type UserRole = "player" | "seller" | "admin";
export type SellerStatus = "pending" | "approved" | "rejected" | "suspended";
export type GameStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "revision_requested"
  | "suspended";
export type BuildPlatform = "windows" | "web";
export type BuildType = "demo" | "full";
export type StorageZone = "quarantine" | "published";
export type ScanStatus = "pending" | "clean" | "infected" | "failed";
export type BuildReviewStatus = "pending" | "approved" | "rejected" | "superseded" | "suspended";
export type OrderStatus = "pending" | "paid" | "failed" | "cancelled" | "refunded";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "cancelled" | "refunded";
export type EntitlementStatus = "active" | "revoked";
export type RefundStatus = "requested" | "approved" | "rejected";
export type RefundTimingBucket = "before_payout" | "after_payout";
export type PayoutStatus = "pending" | "processing" | "paid" | "failed";

export interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_mock: number;
  created_at: string;
}

export interface SellerRow {
  id: string;
  user_id: string;
  studio_name: string;
  slug: string;
  bio: string;
  contact_email: string;
  contact_phone: string;
  payout_account_note: string;
  rights_statement: string;
  provider_seller_ref: string | null;
  kyc_status: string;
  status: SellerStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_mock: number;
  created_at: string;
}

export interface SystemRequirements {
  os?: string;
  processor?: string;
  memory?: string;
  graphics?: string;
  storage?: string;
  browser?: string;
}

export interface GameRow {
  id: string;
  game_code: string;
  seller_id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  tags_json: string;
  price_satang: number;
  currency: string;
  languages_json: string;
  content_warnings_json: string;
  system_requirements_json: string;
  refund_policy: string;
  rights_declaration: string;
  ai_disclosure: string;
  cover_image_url: string;
  screenshots_json: string;
  trailer_note: string;
  platform_coverage_note: string;
  status: GameStatus;
  review_note: string | null;
  featured: number;
  is_mock: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BuildRow {
  id: string;
  game_id: string;
  version: string;
  platform: BuildPlatform;
  build_type: BuildType;
  storage_zone: StorageZone;
  storage_key: string;
  file_name: string;
  file_size_bytes: number;
  sha256_hash: string;
  mime_type: string;
  scan_status: ScanStatus;
  scan_detail: string | null;
  review_status: BuildReviewStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_active: number;
  changelog: string;
  rights_confirmed: number;
  created_at: string;
}

export interface PublicGameSummary {
  id: string;
  gameCode: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  tags: string[];
  priceSatang: number;
  originalPriceSatang: number;
  discountPct: number;
  promoCode: string | null;
  promoTitle: string | null;
  currency: string;
  languages: string[];
  contentWarnings: string[];
  systemRequirements: SystemRequirements;
  refundPolicy: string;
  rightsDeclaration: string;
  aiDisclosure: string;
  coverImageUrl: string;
  screenshots: string[];
  trailerNote: string;
  platformCoverageNote: string;
  status: GameStatus;
  reviewNote: string | null;
  featured: boolean;
  isMock: boolean;
  publishedAt: string | null;
  seller: {
    id: string;
    studioName: string;
    slug: string;
    bio: string;
  };
  platforms: {
    hasWindows: boolean;
    hasWebFull: boolean;
    hasWebDemo: boolean;
  };
  activeBuilds: {
    windowsFull: PublicBuildInfo | null;
    webFull: PublicBuildInfo | null;
    webDemo: PublicBuildInfo | null;
  };
  approvedBuildHistory: PublicBuildInfo[];
}

export interface PublicBuildInfo {
  id: string;
  version: string;
  platform: BuildPlatform;
  buildType: BuildType;
  fileName: string;
  fileSizeBytes: number;
  sha256Hash: string;
  changelog: string;
  isActive: boolean;
  createdAt: string;
  reviewedAt: string | null;
}
