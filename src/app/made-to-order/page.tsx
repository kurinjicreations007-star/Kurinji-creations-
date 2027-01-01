import type { Metadata } from "next";
import Image from "next/image";
import { RequestForm } from "./form";
export const metadata: Metadata = { title: "Made to order", description: "Tell Kurinji Creations about the piece you want, and we will tell you what we can make.", alternates: { canonical: "/made-to-order" } };
export default function MadeToOrder() {
  return (
    <div className="wrap page two two-even">
      <div>
        <h1>Made to order</h1>
        <p className="lead">Tell us about the piece you want. You can add photos of an outfit or a design once WhatsApp opens.</p>
        <RequestForm />
      </div>
      <Image src="/brand/emblem.webp" alt="" width={459} height={300} sizes="20rem" className="made-emblem" />
    </div>
  );
}
