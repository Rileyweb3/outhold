import "@fontsource-variable/figtree";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

const host = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const description = "Paste your wallet and see if your Robinhood Chain liquidity is really beating holding.";
export const metadata: Metadata = {
  metadataBase: new URL(host),
  title: { default: "Outhold: are you beating holding?", template: "%s | Outhold" },
  description,
  openGraph: { title: "Are you beating holding?", description, siteName: "Outhold", images: ["/og.png"] },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};
export const viewport: Viewport = { themeColor: "#1F3DFF" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
