import { tellPeople } from "@/lib/messages";
import { handle, json, needStaff } from "@/lib/server";

/** Staff changed an order, so the customer hears about it now rather than later. */
export const POST = handle(async (req) => { await needStaff(req, "orders", "Only shop staff can do this."); tellPeople(); return json({ ok: true }); });
