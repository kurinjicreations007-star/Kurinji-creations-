"use client";
import Link from "next/link";
import { PieceCard } from "@/components/piece-card";
import { findPiece } from "@/data/shop";
import { useStore } from "@/lib/store";

export function SavedView() {
  const { ready, saved } = useStore();
  if (!ready) return <p className="muted">Opening your saved pieces…</p>;
  if (!saved.length) return <><p className="lead">Press the heart on any piece to keep it here.</p><Link className="btn" href="/shop">Shop all pieces</Link></>;
  return <><h2 className="sr">Your list</h2><div className="grid">{saved.map((s) => <PieceCard key={s} piece={findPiece(s)!} />)}</div></>;
}
