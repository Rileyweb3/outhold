import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./Mark";

const NAV = [["/pools", "Pools"], ["/check", "My LP"], ["/token", "$OUTH"]] as const;
export function Shell({ children }: { children: ReactNode; light?: boolean }) {
  return (
    <>
      <header className="top"><div className="wrap">
        <Link href="/" aria-label="Outhold home"><Logo light /></Link>
        <nav aria-label="Main" className="nav">{NAV.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</nav>
        <div className="topr">
          <Link className="primary sm" href="/check">Check my LP</Link>
          <details className="menu">
            <summary aria-label="Menu"><svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg></summary>
            <div className="drop">{[["/", "Home"], ...NAV].map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</div>
          </details>
        </div>
      </div></header>
      <main>{children}</main>
      <footer><div className="wrap"><Logo light /><p>Outhold is independent. It isn&apos;t run or endorsed by Robinhood or Uniswap. Numbers are estimates from public data, not financial advice.</p></div></footer>
    </>
  );
}
