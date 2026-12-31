"use client";
import { toggleSaved, useStore } from "@/lib/store";
import { Heart } from "./icons";

export function SaveButton({ slug, name }: { slug: string; name: string }) {
  const on = useStore().saved.includes(slug);
  return <button type="button" className="save" aria-pressed={on} aria-label={`Save ${name}`} onClick={() => toggleSaved(slug)}><Heart full={on} /></button>;
}
