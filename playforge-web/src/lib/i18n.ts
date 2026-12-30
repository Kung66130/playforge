export type Locale = "th" | "en";

export const LOCALE_COOKIE_NAME = "pf_locale";

export function normalizeLocale(raw: string | undefined | null): Locale {
  return raw === "en" ? "en" : "th";
}

export const ROLE_LABELS: Record<Locale, Record<"player" | "seller" | "admin", string>> = {
  th: {
    player: "ผู้เล่น",
    seller: "ผู้พัฒนา",
    admin: "ผู้ดูแลระบบ",
  },
  en: {
    player: "Player",
    seller: "Developer",
    admin: "Admin",
  },
};

export const NAV_LABELS: Record<
  Locale,
  {
    store: string;
    browse: string;
    fest: string;
    wishlist: string;
    cart: string;
    library: string;
    studio: string;
    becomeSeller: string;
    admin: string;
    searchPlaceholder: string;
    searchBtn: string;
    logout: string;
    loginSignup: string;
    menu: string;
    closeMenu: string;
    skipToContent: string;
  }
> = {
  th: {
    store: "ร้านค้า",
    browse: "ค้นหาเกม",
    fest: "กิจกรรมเดโม",
    wishlist: "รายการโปรด",
    cart: "ตะกร้า",
    library: "คลังเกม",
    studio: "สตูดิโอ",
    becomeSeller: "สมัครผู้ขาย",
    admin: "ผู้ดูแลระบบ",
    searchPlaceholder: "ค้นหาเกม...",
    searchBtn: "ค้นหา",
    logout: "ออกจากระบบ",
    loginSignup: "เข้าสู่ระบบ / สมัคร",
    menu: "เมนู",
    closeMenu: "ปิดเมนู",
    skipToContent: "ข้ามไปยังเนื้อหาหลัก",
  },
  en: {
    store: "Store",
    browse: "Browse",
    fest: "Demo Fest",
    wishlist: "Wishlist",
    cart: "Cart",
    library: "Library",
    studio: "Studio",
    becomeSeller: "Sell Games",
    admin: "Admin",
    searchPlaceholder: "Search games...",
    searchBtn: "Search",
    logout: "Sign out",
    loginSignup: "Sign in / Sign up",
    menu: "Menu",
    closeMenu: "Close",
    skipToContent: "Skip to main content",
  },
};
