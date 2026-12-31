import type { Metadata } from "next";
import { CheckoutForm } from "./form";
export const metadata: Metadata = { title: "Delivery and order", robots: { index: false } };
export default function Checkout() { return <div className="wrap page"><h1>Delivery and order</h1><CheckoutForm /></div>; }
