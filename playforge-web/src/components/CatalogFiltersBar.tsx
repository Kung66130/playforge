"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

interface Props {
  categories: string[];
  initial: {
    q: string;
    category: string;
    platform: string;
    demo: boolean;
    maxPrice: string;
    sort: string;
  };
}

export function CatalogFiltersBar({ categories, initial }: Props) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q);
  const [category, setCategory] = useState(initial.category);
  const [platform, setPlatform] = useState(initial.platform);
  const [demo, setDemo] = useState(initial.demo);
  const [maxPrice, setMaxPrice] = useState(initial.maxPrice);
  const [sort, setSort] = useState(initial.sort);

  function pushFilters(next: {
    q: string;
    category: string;
    platform: string;
    demo: boolean;
    maxPrice: string;
    sort: string;
  }) {
    const params = new URLSearchParams();
    if (next.q.trim()) params.set("q", next.q.trim());
    if (next.category && next.category !== "all") params.set("category", next.category);
    if (next.platform && next.platform !== "all") params.set("platform", next.platform);
    if (next.demo) params.set("demo", "1");
    if (next.maxPrice.trim()) params.set("maxPrice", next.maxPrice.trim());
    if (next.sort && next.sort !== "newest") params.set("sort", next.sort);
    const qs = params.toString();
    router.push(qs ? `/games?${qs}` : "/games");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    pushFilters({ q, category, platform, demo, maxPrice, sort });
  }

  function handleReset() {
    setQ("");
    setCategory("all");
    setPlatform("all");
    setDemo(false);
    setMaxPrice("");
    setSort("newest");
    router.push("/games");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="pf-card rounded-xl p-4"
      aria-label="ตัวกรองค้นหาเกม"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label htmlFor="filter-q" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
            คำค้นหา
          </label>
          <input
            id="filter-q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ชื่อเกม, แท็ก, หรือสตูดิโอ..."
            className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8] placeholder-[#7D879B]"
          />
        </div>

        <div>
          <label htmlFor="filter-category" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
            หมวดหมู่
          </label>
          <select
            id="filter-category"
            value={category}
            onChange={(e) => {
              const val = e.target.value;
              setCategory(val);
              pushFilters({ q, category: val, platform, demo, maxPrice, sort });
            }}
            className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
          >
            <option value="all">ทุกหมวดหมู่</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-platform" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
            แพลตฟอร์ม
          </label>
          <select
            id="filter-platform"
            value={platform}
            onChange={(e) => {
              const val = e.target.value;
              setPlatform(val);
              pushFilters({ q, category, platform: val, demo, maxPrice, sort });
            }}
            className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
          >
            <option value="all">ทุกแพลตฟอร์ม</option>
            <option value="windows">Windows (ดาวน์โหลด)</option>
            <option value="web">เกมเว็บ (เล่นในเบราว์เซอร์)</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-price" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
            ราคาสูงสุด (บาท)
          </label>
          <input
            id="filter-price"
            type="number"
            min={0}
            step={10}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="เช่น 150"
            className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8] placeholder-[#7D879B]"
          />
        </div>

        <div>
          <label htmlFor="filter-sort" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
            เรียงตาม
          </label>
          <select
            id="filter-sort"
            value={sort}
            onChange={(e) => {
              const val = e.target.value;
              setSort(val);
              pushFilters({ q, category, platform, demo, maxPrice, sort: val });
            }}
            className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
          >
            <option value="newest">เผยแพร่ล่าสุด</option>
            <option value="price_asc">ราคาต่ำไปสูง</option>
            <option value="price_desc">ราคาสูงไปต่ำ</option>
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#2E3442] pt-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#D4DBE8]">
          <input
            type="checkbox"
            checked={demo}
            onChange={(e) => {
              const checked = e.target.checked;
              setDemo(checked);
              pushFilters({ q, category, platform, demo: checked, maxPrice, sort });
            }}
            className="h-4 w-4 accent-[#FF812E]"
          />
          แสดงเฉพาะเกมที่มีเดโมให้ทดลองเล่น
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-[#353D4F] px-3 py-1.5 text-xs font-semibold text-[#D4DBE8] hover:border-[#FF812E] hover:text-[#F5F6F8]"
          >
            ล้างตัวกรอง
          </button>
          <button type="submit" className="pf-btn-primary rounded-lg px-4 py-1.5 text-xs">
            ค้นหาเกม
          </button>
        </div>
      </div>
    </form>
  );
}
