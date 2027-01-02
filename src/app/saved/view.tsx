"use client";
import Link from "next/link";
import { PieceCard } from "@/components/piece-card";
import { Suggest } from "@/components/suggest";
import { useStore } from "@/lib/store";

export function SavedView() {
  const { ready, savedPieces } = useStore();
  if (!ready) return <p className="muted">Opening your saved pieces…</p>;
  if (!savedPieces.length) return <><p className="lead">Press the heart on any piece to keep it here.</p><Link className="btn" href="/shop">Shop all pieces</Link><Suggest /></>;
  return <><h2 className="sr">Your list</h2><div className="grid">{savedPieces.map((s) => <PieceCard key={s.slug} piece={s} grows />)}</div></>;
}
