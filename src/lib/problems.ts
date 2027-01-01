import "server-only";
import { after } from "next/server";
import { clean } from "./clean";
import { tellPeople } from "./messages";
import { canTakeOrders, rpc } from "./server";

/** Writes a problem down for the owner, who sees it under Shop health. The full error goes only to the server's own log. Never fails itself. */
export async function problem(side: "server" | "browser", place: string, e: unknown) {
  console.error(side, place, e);
  if (!canTakeOrders()) return;
  try { await rpc("note_problem", { p_side: side, p_place: clean(place, 120), p_message: clean(e instanceof Error ? e.message : e, 300) }); if (side === "server") tellPeople(); } catch (why) { console.error("The problem could not be written down", why); }
}
/** The same, after the answer has gone out. */
export const later = (place: string, e: unknown) => after(() => problem("server", place, e));
