import Link from "next/link";
import { notFound } from "next/navigation";
import { HoldBar } from "@/components/HoldBar";
import { Shell } from "@/components/Shell";
import { TokenIcon } from "@/components/Token";
import { aprText, compact, signed } from "@/lib/format";
import { getPools } from "@/lib/pools";

export const revalidate = 120;
export const metadata = { title: "Pool" };
export default async function Page({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  let pools: Awaited<ReturnType<typeof getPools>>["pools"] = [];
  try { pools = (await getPools()).pools; } catch { /* below */ }
  const p = pools.find((x) => x.address.toLowerCase() === address.toLowerCase());
  if (!p) notFound();
  const h = p.hold;
  return (
    <Shell>
      <section className="wrap block pool">
        <Link href="/pools" className="back">← All pools</Link>
        <div className="poolhead">
          <TokenIcon src={p.image} symbol={p.base.symbol} size={64} />
          <div><h1 className="h2">{p.base.symbol}/{p.quote.symbol}</h1><p className="note">{p.base.name} · Uniswap {p.version}{p.feePct !== null ? ` · ${p.feePct}% fee` : ""} · {p.ageDays} days old</p></div>
        </div>
        <div className="grid4">
          <div className="card"><small>Price</small><b>${p.priceUsd < 0.01 ? p.priceUsd.toPrecision(3) : p.priceUsd.toLocaleString("en-US", { maximumFractionDigits: 4 })}</b><span className={(p.change.h24 ?? 0) >= 0 ? "pos" : "neg"}>{p.change.h24 === null ? "" : signed(p.change.h24, 1) + " today"}</span></div>
          <div className="card"><small>Volume 24h</small><b>{compact(p.volume24)}</b><span className="note">{p.txns24.toLocaleString("en-US")} trades</span></div>
          <div className="card"><small>Liquidity</small><b>{compact(p.liquidity)}</b></div>
          <div className="card"><small>Fee APR</small><b>{p.apr === null ? "–" : aprText(p.apr)}</b><span className="note">{p.fees24 === null ? "" : compact(p.fees24) + " in fees today"}</span></div>
        </div>
        <div className="card holdcard">
          <div><h2>Hold Score</h2><HoldBar score={h?.score ?? null} /></div>
          {h ? (
            <>
              <p className="lead">{h.score >= 0 ? `Over the last 24 hours, liquidity here beat just holding ${p.base.symbol} and ${p.quote.symbol}.` : `Over the last 24 hours, just holding ${p.base.symbol} and ${p.quote.symbol} did better than supplying liquidity here.`}</p>
              <dl className="ledger">
                <div><dt>Fees earned</dt><dd>{signed(h.fees)}</dd></div>
                <div><dt>Lost to price moves</dt><dd>{signed(h.price)}</dd></div>
                <div className="sum"><dt>Versus holding</dt><dd>{signed(h.score)}</dd></div>
              </dl>
              <p className="note">Per $100 supplied across the full price range. Narrower ranges earn more fees and lose more to price moves.</p>
            </>
          ) : <p className="note">We can&apos;t work this out for this pool yet, usually because its fee changes trade by trade or its volume looks unreliable.</p>}
        </div>
        <div className="row">
          <Link className="primary" href="/check">Check my position</Link>
          <a className="secondary" href={p.url} target="_blank" rel="noreferrer">Price chart</a>
        </div>
      </section>
    </Shell>
  );
}
