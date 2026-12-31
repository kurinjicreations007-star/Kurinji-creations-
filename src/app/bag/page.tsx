import type { Metadata } from "next";
import { BagView } from "./view";
export const metadata: Metadata = { title: "Bag", robots: { index: false } };
export default function BagPage() { return <div className="wrap page"><h1>Your bag</h1><BagView /></div>; }
