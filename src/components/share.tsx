"use client";
import { useState } from "react";

export function Share({ name }: { name: string }) {
  const [msg, setMsg] = useState("");
  const share = async () => {
    const url = location.origin + location.pathname;
    try { if (navigator.share) await navigator.share({ title: name, url }); else { await navigator.clipboard.writeText(url); setMsg("Link copied."); } }
    catch (e) { if ((e as Error).name !== "AbortError") setMsg(`Copy this link: ${url}`); }
  };
  return <p className="share"><button type="button" className="textbtn" onClick={share}>Share this piece</button> <span role="status">{msg}</span></p>;
}
