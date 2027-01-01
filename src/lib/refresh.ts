import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { piecesTag } from "./pieces";

/** Makes the shop read its data again. A page that was being built at that very moment could still be stored
 *  with the old data, so a second pass follows once any such page is finished. */
export function refreshPieces() {
  revalidateTag(piecesTag, { expire: 0 });
  after(async () => { await new Promise((r) => setTimeout(r, 3000)); revalidateTag(piecesTag, { expire: 0 }); });
}
