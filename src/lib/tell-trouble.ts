"use client";
// Lost connections and add-ons are not faults of the shop.
const noise = /failed to fetch|load failed|networkerror|network error|aborted|aborterror|resizeobserver|script error|extension:\/\//i;
let told = 0;
/** Says that something on a page broke: the page and the error, nothing about the visitor. */
export function tellTrouble(e: unknown) {
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e ?? "");
  if (!message || noise.test(message) || (e instanceof Error && /extension:\/\//.test(e.stack ?? "")) || told++ >= 3) return;
  void fetch("/api/trouble", { method: "POST", keepalive: true, body: JSON.stringify({ place: location.pathname, message: message.slice(0, 400) }) }).catch(() => undefined);
}
