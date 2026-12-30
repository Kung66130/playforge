import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Playforge — ร้านเกมดิจิทัลไทย",
    short_name: "Playforge",
    description:
      "ร้านเกมดิจิทัลสำหรับตลาดไทย รองรับทั้งเกม Windows แบบดาวน์โหลดและเกมเว็บพร้อมทดลองเล่นเดโมทันที",
    start_url: "/",
    display: "standalone",
    background_color: "#111318",
    theme_color: "#FF812E",
    lang: "th",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
