"use client";
import { useEffect, useState } from "react";
import { db } from "./db";
import { Products } from "./products";
import { NewPassword, SignIn } from "./sign-in";

export function Admin() {
  const [who, setWho] = useState<string | null>(), [recovery, setRecovery] = useState(false);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setWho(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (who === undefined) return <><h1>Manage products</h1><p className="muted">Checking your sign-in…</p></>;
  if (who && recovery) return <NewPassword done={() => setRecovery(false)} />;
  return who ? <Products who={who} /> : <SignIn />;
}
