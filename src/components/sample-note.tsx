import { hasSamples } from "@/data/shop";

export const SampleNote = ({ show = hasSamples }: { show?: boolean }) => show
  ? <p className="sample">Sample catalogue: these pictures are computer drawings and the prices are examples, until the real pieces are added.</p>
  : null;
