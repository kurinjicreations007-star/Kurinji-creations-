"use client";
import { useEffect } from "react";
import { tellTrouble } from "@/lib/tell-trouble";
/** Listens for errors that nothing else caught. */
export function Trouble() {
  useEffect(() => {
    const error = (e: ErrorEvent) => { if (e.filename.startsWith(location.origin)) tellTrouble(e.error ?? e.message); }, lost = (e: PromiseRejectionEvent) => { if (e.reason instanceof Error) tellTrouble(e.reason); };
    addEventListener("error", error); addEventListener("unhandledrejection", lost);
    return () => { removeEventListener("error", error); removeEventListener("unhandledrejection", lost); };
  }, []);
  return null;
}
