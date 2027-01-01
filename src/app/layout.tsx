import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/marcellus/latin-400.css";
import "@fontsource-variable/montserrat/wght.css";
import "./globals.css";
import { AccountSync } from "@/components/account-sync";
import { BagDrawer } from "@/components/bag-drawer";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Visit } from "@/components/visit";
import { PiecesProvider } from "@/components/pieces-provider";
import { shop } from "@/data/shop";
import { getHomeText } from "@/lib/home";
import { getPieces } from "@/lib/pieces";

const description = "Handcrafted jewellery and accessories in sapphire blue and silver: necklaces, earrings, rings, bangles, anklets and hairpins.";
export const metadata: Metadata = {
  metadataBase: new URL(shop.url),
  title: { default: "Kurinji Creations: handcrafted jewellery", template: "%s | Kurinji Creations" },
  description,
  openGraph: { siteName: shop.name, type: "website", locale: "en_IN", description },
};
export const viewport: Viewport = { themeColor: "#010511", colorScheme: "dark" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [pieces, { announcement }] = await Promise.all([getPieces(), getHomeText()]);
  return (
    <html lang="en-IN">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <PiecesProvider pieces={pieces}>
          {announcement && <p className="announce">{announcement}</p>}
          <Header />
          <main id="main" tabIndex={-1}>{children}</main>
          <BagDrawer />
          <AccountSync />
          <Visit />
        </PiecesProvider>
        <Footer />
      </body>
    </html>
  );
}
