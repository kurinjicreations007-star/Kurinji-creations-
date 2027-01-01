"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { countVisit } from "@/lib/visits";
/** Counts a visit to the shop. Time spent in the admin is not one. */
export function Visit() {
  const path = usePathname();
  useEffect(() => { if (!path.startsWith("/admin")) countVisit("visit"); }, [path]);
  return null;
}
