import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Providers } from "@/components/providers";
import { WalletButton } from "@/components/wallet-button";
import { brand } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${brand.name} — ${brand.tagline}`,
  description: brand.description,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <Providers>
          <header className="site-header">
            <Logo />
            <WalletButton />
          </header>
          {children}
          <aside className="site-disclaimer" aria-label="Experimental software notice">
            <strong>Experimental testnet software</strong>
            <p>
              Vouch is a hackathon prototype running on Monad Testnet. It has been internally
              tested, but it has not been independently audited. Do not use real funds. Check-in
              confirms a wallet action, not physical attendance, and codes can be shared. Review
              every wallet transaction before approving it.
            </p>
          </aside>
          <footer className="site-footer">
            <span>Plans with consequences.</span>
            <span>Monad Testnet only.</span>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
