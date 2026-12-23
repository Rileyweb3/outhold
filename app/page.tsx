import Link from "next/link";
import { HoldBar } from "@/components/HoldBar";
import { Mark } from "@/components/Mark";
import { PoolsTable } from "@/components/PoolsTable";
import { Shell } from "@/components/Shell";
import { TokenIcon } from "@/components/Token";
import { aprText, compact } from "@/lib/format";
import { getPools, type Pool } from "@/lib/pools";

export const revalidate = 120;

function Pick({ p }: { p: Pool }) {
  return (
    <Link href={`/pools/${p.address}`} className="pick">
      <span className="pcell"><TokenIcon src={p.image} symbol={p.base.symbol} size={44} /><span><b>{p.base.symbol}/{p.quote.symbol}</b><small>APR {p.apr === null ? "–" : aprText(p.apr)} · {compact(p.liquidity)}</small></span></span>
      <HoldBar score={p.hold?.score ?? null} />
    </Link>
  );
}

export default async function Home() {
  let data;
  try { data = await getPools(); } catch { data = null; }
  const pools = data?.pools ?? [];
  const scored = pools.filter((p) => p.hold && p.liquidity >= 50_000);
  const best = [...scored].sort((a, b) => b.hold!.score - a.hold!.score).slice(0, 3);
  const worst = [...scored].sort((a, b) => a.hold!.score - b.hold!.score).slice(0, 3);
  const volume = pools.reduce((s, p) => s + p.volume24, 0), fees = pools.reduce((s, p) => s + (p.fees24 ?? 0), 0);
  return (
    <Shell>
      <section className="hero2"><div className="wrap">
        <div className="herot">
          <p className="kicker"><span className="dot" />Live on Robinhood Chain</p>
          <h1>Which pools actually <em>beat holding?</em></h1>
          <p className="lead">APR only counts fees. The Hold Score also counts what price moves take back, so you can see which pools are really paying today.</p>
        </div>
        <Mark ring="#3D5AFE" ball="#FFB3D4" />
      </div></section>

      <section className="wrap" aria-label="Today on Robinhood Chain"><div className="stats">
        <div><small>ETH</small><b>{data?.ethPrice ? "$" + data.ethPrice.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "–"}</b></div>
        <div><small>Pools tracked</small><b>{pools.length}</b></div>
        <div><small>Volume 24h</small><b>{compact(volume)}</b></div>
        <div><small>LP fees 24h</small><b>{compact(fees)}</b></div>
      </div></section>

      {best.length > 0 && (
        <section className="wrap picks">
          <div><h2>Beating holding today</h2><div className="plist">{best.map((p) => <Pick key={p.address} p={p} />)}</div></div>
          <div><h2>Losing to holding</h2><div className="plist">{worst.map((p) => <Pick key={p.address} p={p} />)}</div></div>
        </section>
      )}

      <section className="wrap block">
        <div className="bhead"><h2>Pools</h2><p className="note">Updated every 2 minutes. Hold Score = 24h fees plus the effect of price moves, for liquidity across the full price range.</p></div>
        {pools.length ? <PoolsTable pools={pools} limit={15} /> : <p className="empty">Pool data is taking a moment to load. Refresh in a minute.</p>}
      </section>

      <section className="wrap duo">
        <Link href="/check" className="card cta">
          <Mark ring="#fff" ball="#FFB3D4" size={64} />
          <h3>Already in a pool?</h3>
          <p>Paste your wallet and see if your positions are beating holding, with fees, price moves and gas broken down.</p>
          <span className="primary">Check my LP</span>
        </Link>
        <Link href="/pools" className="card">
          <h3>Every pool, scored</h3>
          <p>Browse all Uniswap pools on Robinhood Chain, including stock tokens, and sort by Hold Score.</p>
          <span className="secondary">See all pools</span>
        </Link>
      </section>
    </Shell>
  );
}
