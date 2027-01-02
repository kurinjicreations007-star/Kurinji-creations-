import { ViewTransition, type ReactNode } from "react";

/** One page fades out while the next one comes in. */
export default function Page({ children }: { children: ReactNode }) { return <ViewTransition enter="page" exit="page" default="none">{children}</ViewTransition>; }
