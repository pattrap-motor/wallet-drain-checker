import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://wallet-drain-checker.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Wallet Drain Checker — Check If Your Wallet Is Drained",
  description:
    "Free wallet drain checker: paste a public EVM address to check if a wallet is drained, review risky token approvals, and spot suspicious outbound transfers on Ethereum, Base, Arbitrum, BNB Chain, and Polygon.",
  keywords: [
    "wallet drain checker",
    "check if wallet is drained",
    "token approval checker",
    "wallet security check",
    "EVM wallet checker",
    "drainer detection",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Wallet Drain Checker",
    title: "Wallet Drain Checker — Check If Your Wallet Is Drained",
    description:
      "Paste a public wallet address and get a plain-English risk report: drain patterns, risky token permissions, and flagged counterparties.",
    url: siteUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Wallet Drain Checker — Check If Your Wallet Is Drained",
    description:
      "Free, read-only EVM wallet safety check with plain-English findings. No seed phrase, ever.",
  },
  robots: { index: true, follow: true },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Wallet Drain Checker",
  url: siteUrl,
  applicationCategory: "SecurityApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: { "@type": "Organization", name: "Ciptanala Devs" },
  description:
    "A free, read-only checker that helps people see whether an EVM wallet shows drain patterns, risky token approvals, or flagged counterparties.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
