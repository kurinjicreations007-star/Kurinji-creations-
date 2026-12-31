import type { Metadata } from "next";
import { getSelling } from "@/lib/selling";
import { BagView } from "./view";
export const metadata: Metadata = { title: "Bag", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function BagPage() { return <div className="wrap page"><h1>Your bag</h1><BagView selling={await getSelling()} /></div>; }
