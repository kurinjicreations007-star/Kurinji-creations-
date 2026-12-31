import type { Metadata } from "next";
import { Admin } from "./admin";
export const metadata: Metadata = { title: "Manage products", robots: { index: false, follow: false } };
export default function AdminPage() { return <div className="wrap page"><Admin /></div>; }
