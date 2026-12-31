"use client";
import Image from "next/image";
import { useState } from "react";
import type { Picture } from "@/data/shop";

export function Gallery({ images }: { images: Picture[] }) {
  const [at, setAt] = useState(0);
  return (
    <div className="gallery">
      <div className="gallery-main"><Image key={at} src={images[at].src} alt={images[at].alt} fill priority quality={88} sizes="(min-width: 60rem) 50vw, 100vw" /></div>
      {images.length > 1 && <div className="thumbs">{images.map((im, i) => (
        <button key={im.src} type="button" aria-label={`Show picture ${i + 1} of ${images.length}`} aria-pressed={i === at} onClick={() => setAt(i)}><Image src={im.src} alt="" fill sizes="5rem" /></button>
      ))}</div>}
    </div>
  );
}
