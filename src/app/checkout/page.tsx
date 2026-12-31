import type { Metadata } from "next";
import { getSelling } from "@/lib/selling";
import { CheckoutForm } from "./form";
export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Checkout() { return <div className="wrap page"><h1>Checkout</h1><CheckoutForm selling={await getSelling()} /></div>; }
