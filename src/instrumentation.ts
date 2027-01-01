import type { Instrumentation } from "next";

/** Next calls this when a page could not be made. Problems in src/app/api are caught there. */
export const onRequestError: Instrumentation.onRequestError = async (e, req) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { problem } = await import("./lib/problems");
  await problem("server", req.path.split("?")[0], e);
};
