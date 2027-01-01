"use client";
import { useEffect } from "react";
import { track, type Thing } from "@/lib/track";
export function TrackView({ id, name, price, type }: Thing) {
  // Waits a moment, so that the page view is counted first.
  useEffect(() => { const t = setTimeout(() => track("view", [{ id, name, price, type }]), 50); return () => clearTimeout(t); }, [id, name, price, type]);
  return null;
}
