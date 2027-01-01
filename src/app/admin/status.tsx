import type { Said } from "./db";
export const Status = ({ msg }: { msg?: Said }) => <p role="status" className={msg?.bad ? "adm-msg error" : "adm-msg"}>{msg?.text}</p>;
