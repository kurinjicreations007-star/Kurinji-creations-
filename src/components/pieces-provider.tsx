"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { Piece } from "@/data/shop";

const Pieces = createContext<Piece[]>([]);
export const usePieces = () => useContext(Pieces);
export const PiecesProvider = ({ pieces, children }: { pieces: Piece[]; children: ReactNode }) => <Pieces value={pieces}>{children}</Pieces>;
