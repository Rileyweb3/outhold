import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./Mark";

export function Shell({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <>
      <header className={light ? "top light" : "top"}><div className="wrap"><Link href="/" aria-label="Outhold home"><Logo light={light} /></Link><nav aria-label="Main"><Link href="/#how">How it works</Link><Link href="/#token">$OUTH</Link>{!light && <Link className="navbtn" href="/">Check a wallet</Link>}</nav></div></header>
      <main>{children}</main>
      <footer><div className="wrap"><Logo light /><p>Outhold is independent. It isn&apos;t run or endorsed by Robinhood or Uniswap. Results are estimates from public data, not financial advice.</p></div></footer>
    </>
  );
}
