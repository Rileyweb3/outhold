"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { aprText, compact, signed } from "@/lib/format";
import type { Pool } from "@/lib/pools";
import { HoldBar } from "./HoldBar";
import { TokenIcon } from "./Token";

const SORTS = { hold: "Hold Score", volume: "Volume", apr: "APR", liquidity: "Liquidity" } as const;
type Sort = keyof typeof SORTS;
const val = (p: Pool, s: Sort) => (s === "hold" ? p.hold?.score : s === "apr" ? p.apr : s === "volume" ? p.volume24 : p.liquidity) ?? -Infinity;

export function PoolsTable({ pools, limit }: { pools: Pool[]; limit?: number }) {
  const [tab, setTab] = useState<"all" | "stocks">("all");
  const [sort, setSort] = useState<Sort>("volume");
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return pools
      .filter((p) => (tab === "stocks" ? p.stock : true))
      .filter((p) => !term || `${p.base.symbol} ${p.quote.symbol} ${p.base.name}`.toLowerCase().includes(term))
      .sort((a, b) => val(b, sort) - val(a, sort));
  }, [pools, tab, sort, q]);
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <div className="pools">
      <div className="ptools">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "all"} onClick={() => setTab("all")}>Trending</button>
          <button role="tab" aria-selected={tab === "stocks"} onClick={() => setTab("stocks")}>Stocks</button>
        </div>
        <div className="pctl">
          <label className="search"><span className="sr">Search pools</span><svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg><input id="pool-search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label className="sortsel"><span className="sr">Sort by</span>
            <select id="pool-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
        </div>
      </div>
      <div className="ptable" role="table" aria-label="Pools">
        <div className="prow phd" role="row">
          <span role="columnheader">Pool</span><span role="columnheader" className="c-ch">24h</span><span role="columnheader" className="c-vol">Volume</span><span role="columnheader" className="c-liq">Liquidity</span><span role="columnheader" className="c-apr">APR</span><span role="columnheader">Hold Score</span>
        </div>
        {shown.map((p) => (
          <Link key={p.address} href={`/pools/${p.address}`} className="prow" role="row">
            <span className="pcell" role="cell"><TokenIcon src={p.image} symbol={p.base.symbol} /><span><b>{p.base.symbol}/{p.quote.symbol}</b><small>{p.feePct !== null ? `${p.feePct}% · ` : ""}{p.version} · {p.ageDays}d</small></span></span>
            <span role="cell" className={"c-ch " + ((p.change.h24 ?? 0) >= 0 ? "pos" : "neg")}>{p.change.h24 === null ? "–" : signed(p.change.h24, 1)}</span>
            <span role="cell" className="c-vol">{compact(p.volume24)}</span>
            <span role="cell" className="c-liq">{compact(p.liquidity)}</span>
            <span role="cell" className="c-apr">{p.apr === null ? "–" : aprText(p.apr)}</span>
            <span role="cell"><HoldBar score={p.hold?.score ?? null} /></span>
          </Link>
        ))}
        {!shown.length && <p className="empty">No pools match that search.</p>}
      </div>
      {limit && rows.length > limit && <p className="more"><Link className="secondary" href="/pools">See all {rows.length} pools</Link></p>}
    </div>
  );
}
