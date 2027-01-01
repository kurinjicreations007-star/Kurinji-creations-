"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import type { Picture } from "@/data/shop";
import { Close } from "./icons";

export function Gallery({ images }: { images: Picture[] }) {
  const [at, setAt] = useState(0), [open, setOpen] = useState(false), zoom = useRef<HTMLDialogElement>(null), now = images[at];
  return (
    <div className="gallery">
      <button type="button" className="gallery-main" aria-label={`Enlarge: ${now.alt}`} onClick={() => { setOpen(true); zoom.current?.showModal(); }}><Image key={`b${at}`} className="gallery-back" src={now.src} alt="" fill sizes="5rem" /><Image key={at} src={now.src} alt={now.alt} fill priority fetchPriority="high" quality={88} sizes="(min-width: 60rem) 50vw, 100vw" /></button>
      {images.length > 1 && <div className="thumbs">{images.map((im, i) => (
        <button key={im.src} type="button" aria-label={`Show picture ${i + 1} of ${images.length}`} aria-pressed={i === at} onClick={() => setAt(i)}><Image src={im.src} alt="" fill sizes="5rem" /></button>
      ))}</div>}
      <dialog ref={zoom} className="zoom" aria-label="Enlarged picture" onClose={() => setOpen(false)}>
        <button type="button" className="tool" aria-label="Close enlarged picture" onClick={() => zoom.current?.close()}><Close /></button>
        <div className="zoom-in" tabIndex={0} role="region" aria-label="Scroll to look around">{open && <Image src={now.src} alt={now.alt} width={1600} height={2000} quality={88} sizes="1600px" />}</div>
      </dialog>
    </div>
  );
}
