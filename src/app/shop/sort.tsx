"use client";
import { useRouter } from "next/navigation";

export function Sort({ type, value }: { type?: string; value: string }) {
  const router = useRouter();
  return (
    <label className="sort">Sort by
      <select value={value} onChange={(e) => {
        const q = new URLSearchParams({ ...(type && { type }), ...(e.target.value !== "featured" && { sort: e.target.value }) }).toString();
        router.replace(q ? `/shop?${q}` : "/shop", { scroll: false });
      }}>
        <option value="featured">Featured</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option>
      </select>
    </label>
  );
}
