"use client";
import Image from "next/image";
import { useRef, useState, ViewTransition } from "react";
import type { Picture } from "@/data/shop";
import { Close } from "./icons";

/** The pictures sit side by side, so a finger can swipe through them. The small ones below jump to one. */
export function Gallery({ images, name }: { images: Picture[]; name: string }) {
  const [at, setAt] = useState(0), [open, setOpen] = useState(false), zoom = useRef<HTMLDialogElement>(null), row = useRef<HTMLDivElement>(null), now = images[at];
  const moved = () => { const r = row.current; if (r?.clientWidth) setAt(Math.min(images.length - 1, Math.max(0, Math.round(r.scrollLeft / r.clientWidth)))); };
  return (
    <div className="gallery">
      <ViewTransition name={name} share="grow" default="none"><div className="slides" ref={row} onScroll={moved}>{images.map((im, i) => (
        <button key={im.src} type="button" className="gallery-main" inert={i !== at} aria-label={`Enlarge: ${im.alt}`} onClick={() => { setOpen(true); zoom.current?.showModal(); }}>
          <Image className="gallery-back" src={im.src} alt="" fill sizes="5rem" /><Image src={im.src} alt={im.alt} fill priority={!i} fetchPriority={i ? undefined : "high"} quality={88} sizes="(min-width: 60rem) 50vw, 100vw" />
        </button>
      ))}</div></ViewTransition>
      {images.length > 1 && <div className="thumbs">{images.map((im, i) => (
        <button key={im.src} type="button" aria-label={`Show picture ${i + 1} of ${images.length}`} aria-pressed={i === at} onClick={() => row.current?.scrollTo({ left: i * row.current.clientWidth })}><Image src={im.src} alt="" fill sizes="5rem" /></button>
      ))}</div>}
      <dialog ref={zoom} className="zoom" aria-label="Enlarged picture" onClose={() => setOpen(false)}>
        <button type="button" className="tool" aria-label="Close enlarged picture" onClick={() => zoom.current?.close()}><Close /></button>
        <div className="zoom-in" tabIndex={0} role="region" aria-label="Scroll to look around">{open && <Image src={now.src} alt={now.alt} width={1600} height={2000} quality={88} sizes="1600px" />}</div>
      </dialog>
    </div>
  );
}
