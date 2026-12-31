"use client";
import { MAX_QTY } from "@/lib/store";

export function Qty({ value, onChange, name, min = 1, max = MAX_QTY }: { value: number; onChange: (n: number) => void; name: string; min?: number; max?: number }) {
  return (
    <div className="qty" role="group" aria-label={`Quantity of ${name}`}>
      <button type="button" aria-label="One fewer" disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output>{value}</output>
      <button type="button" aria-label="One more" disabled={value >= Math.min(max, MAX_QTY)} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
