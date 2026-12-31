import type { Metadata } from "next";
import { canPayOnline } from "@/lib/razorpay";
import { canTakeOrders } from "@/lib/server";
import { Admin } from "./admin";
export const metadata: Metadata = { title: "Manage the shop", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function AdminPage() { return <div className="wrap page"><Admin keys={{ orders: canTakeOrders(), online: canPayOnline() }} /></div>; }
