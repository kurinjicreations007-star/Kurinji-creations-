import { percentOff, priceFrom, pricesVary, rupees, type Piece } from "@/data/shop";
import { Star } from "./icons";

export const Price = ({ piece }: { piece: Piece }) => {
  const off = percentOff(piece);
  return <p className="price">{pricesVary(piece) && "From "}{rupees(priceFrom(piece))}{off > 0 && <> <s><span className="sr">MRP </span>{rupees(piece.mrp!)}</s> <span className="off">{off}% off</span></>}{!piece.stock && <span className="muted"> Sold out</span>}</p>;
};
export const Rating = ({ value, count }: { value: number; count?: number }) => <span className="rating"><Star /><span className="sr">Rated </span>{value.toFixed(1)}<span className="sr"> out of 5</span>{count !== undefined && <span className="muted">({count}<span className="sr"> reviews</span>)</span>}</span>;
