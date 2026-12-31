"use client";
import Image from "next/image";
import { useState } from "react";

export function Gallery({ images }: { images: { file: string; alt: string }[] }) {
  const [at, setAt] = useState(0);
  return (
    <div className="gallery">
      <div className="gallery-main"><Image key={at} src={`/pieces/${images[at].file}`} alt={images[at].alt} fill priority quality={88} sizes="(min-width: 60rem) 50vw, 100vw" /></div>
      {images.length > 1 && <div className="thumbs">{images.map((im, i) => (
        <button key={im.file} type="button" aria-label={`Show picture ${i + 1} of ${images.length}`} aria-pressed={i === at} onClick={() => setAt(i)}><Image src={`/pieces/${im.file}`} alt="" fill sizes="5rem" /></button>
      ))}</div>}
    </div>
  );
}
