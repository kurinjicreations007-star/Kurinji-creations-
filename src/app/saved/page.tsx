import type { Metadata } from "next";
import { SavedView } from "./view";
export const metadata: Metadata = { title: "Saved pieces", robots: { index: false } };
export default function Saved() { return <div className="wrap page"><h1>Saved pieces</h1><SavedView /></div>; }
