import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource/lato/latin-400.css";
import "@fontsource/lato/latin-700.css";
import "./fonts/rupee.css";
import "./globals.css";
import { AccountSync } from "@/components/account-sync";
import { BagDrawer } from "@/components/bag-drawer";
import { ChooseSheet } from "@/components/quick-add";
import { TabBar } from "@/components/tab-bar";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Tracking } from "@/components/tracking";
import { Trouble } from "@/components/trouble";
import { Visit } from "@/components/visit";
import { PiecesProvider } from "@/components/pieces-provider";
import { shop } from "@/data/shop";
import { getTracking } from "@/lib/contact";
import { getAnnouncement } from "@/lib/home";
import { getPieces } from "@/lib/pieces";

const description = "Handcrafted jewellery and accessories in sapphire blue and silver: necklaces, earrings, rings, bangles, anklets and hairpins.";
export const metadata: Metadata = {
  metadataBase: new URL(shop.url),
  title: { default: "Kurinji Creations: handcrafted jewellery", template: "%s | Kurinji Creations" },
  description,
  openGraph: { siteName: shop.name, type: "website", locale: "en_IN", description },
};
export const viewport: Viewport = { themeColor: "#010511", colorScheme: "dark", viewportFit: "cover" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [pieces, announcement, tracking] = await Promise.all([getPieces(), getAnnouncement(), getTracking()]);
  return (
    <html lang="en-IN">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <PiecesProvider pieces={pieces}>
          {announcement && <p className="announce">{announcement}</p>}
          <Header />
          <main id="main" tabIndex={-1}>{children}</main>
          <TabBar />
          <ChooseSheet />
          <BagDrawer />
          <AccountSync />
          <Visit />
          <Trouble />
        </PiecesProvider>
        <Footer stats={!!(tracking.ga4 || tracking.pixel)} />
        {(tracking.ga4 || tracking.pixel) && <Tracking {...tracking} />}
      </body>
    </html>
  );
}
