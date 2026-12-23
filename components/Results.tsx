"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { age, pct, short, usd } from "@/lib/format";
import type { Result } from "@/lib/math";
import type { PositionReport, WalletReport } from "@/lib/types";
import { Mark } from "./Mark";
import { Share } from "./Share";

function reason(r: Result): string {
  if (Math.abs(r.net) < 0.01) return "You're level with holding.";
  if (r.net > 0) return r.priceEffect >= 0 ? "Fees and price moves both worked in your favor." : `Your fees more than covered the ${usd(Math.abs(r.priceEffect))} you lost to price moves.`;
  if (r.gas > r.fees + Math.min(0, r.priceEffect) && r.priceEffect > -r.gas) return "Gas cost more than you earned.";
  return r.fees > 0 ? `Prices moved more than your fees could cover. You earned ${usd(r.fees)} but lost ${usd(Math.abs(r.priceEffect))}.` : "Prices moved and this earned no fees to make up for it.";
}

export function Ledger({ r }: { r: Result }) {
  return (
    <dl className="ledger">
      <div><dt>If you had held</dt><dd>{usd(r.held)}</dd></div>
      <div><dt>{r.priceEffect > 0 ? "Gained from price moves" : "Lost to price moves"}</dt><dd>{usd(r.priceEffect, true)}</dd></div>
      <div><dt>Fees earned</dt><dd>{usd(r.fees, true)}</dd></div>
      <div><dt>Gas paid</dt><dd>{usd(-r.gas)}</dd></div>
      <div className="sum"><dt>What you have</dt><dd>{usd(r.have)}</dd></div>
    </dl>
  );
}

export function Verdict({ r, caption, share = true, example = false }: { r: Result; caption: string; share?: boolean; example?: boolean }) {
  const ahead = r.net >= 0;
  return (
    <section className={"verdict " + (ahead ? "ahead" : "behind")} aria-label="Your result">
      <div className="wrap split">
        <div>
          {example && <p className="tag">Example, not a real wallet</p>}
          <h1><span>{ahead ? "You’re beating holding by" : "Holding is beating you by"}</span><strong>{usd(Math.abs(r.net))}</strong></h1>
          <p className="lead">{r.pct !== null && <b>{pct(r.pct)} {ahead ? "better" : "worse"} than holding. </b>}{reason(r)}</p>
          {share && <Share result={r} caption={caption} />}
        </div>
        <Mark inside={!ahead} ring={ahead ? "#4D6BFF" : "#3A4060"} ball={ahead ? "#FFB3D4" : "#FF7AB6"} />
      </div>
    </section>
  );
}

const LABEL = { "in range": "Earning fees", "out of range": "Out of range", closed: "Closed", moved: "Moved" } as const;
function Position({ p, now }: { p: PositionReport; now: number }) {
  const name = p.symbol0 ? `${p.symbol0} / ${p.symbol1}` : `Position ${p.id}`;
  const head = (
    <>
      <span className="pname"><b>{name}</b><small>{p.feePct ? `${p.feePct}% fee, ` : ""}Uniswap {p.version}, opened {age(p.openedAt, now)}</small></span>
      <span className={"chip " + p.status.replaceAll(" ", "-")}>{p.problem && p.status !== "moved" ? "Not counted" : LABEL[p.status]}</span>
      <span className={"pnet " + (p.result ? (p.result.net >= 0 ? "up" : "down") : "")}>{p.result ? <>{usd(p.result.net, true)}{p.result.pct !== null && <small>{pct(p.result.pct)} {p.result.net >= 0 ? "ahead" : "behind"}</small>}</> : null}</span>
    </>
  );
  if (!p.result) return <li className="flat"><div className="phead">{head}</div><p>{p.problem}</p></li>;
  return <li><details><summary className="phead">{head}</summary><div className="pbody"><p>{reason(p.result)}</p><Ledger r={p.result} /></div></details></li>;
}

export function Report({ report }: { report: WalletReport }) {
  const counted = report.positions.filter((p) => p.result).length;
  const skipped = report.positions.length - counted;
  const caption = counted === 1 ? `${report.positions.find((p) => p.result)!.symbol0} / ${report.positions.find((p) => p.result)!.symbol1} pool` : `Across ${counted} liquidity positions`;
  return (
    <>
      {report.total ? <Verdict r={report.total} caption={caption} /> : (
        <section className="verdict behind"><div className="wrap"><h1 className="small">We couldn&apos;t work out a result</h1><p className="lead">We found positions in this wallet, but none we can measure fairly yet. The reasons are below.</p></div></section>
      )}
      <section className="wrap report">
        {report.total && <div><h2>How we got there</h2><Ledger r={report.total} /><p className="note">Everything is valued at today&apos;s prices. Tokens you took out are counted as if you still have them. Gas covers opening, changing and closing positions.</p></div>}
        <div>
          <h2>{report.positions.length === 1 ? "Your position" : "Your positions"}</h2>
          <ul className="positions">{report.positions.map((p) => <Position key={p.version + p.id} p={p} now={report.checkedAt} />)}</ul>
          {skipped > 0 && report.total && <p className="note">{skipped} {skipped === 1 ? "position isn't" : "positions aren't"} included in your result.</p>}
          {report.totalFound > report.positions.length && <p className="note">Showing the {report.positions.length} most recent of {report.totalFound.toLocaleString("en-US")} positions.</p>}
        </div>
      </section>
    </>
  );
}

export function Results({ address }: { address: string }) {
  const [state, setState] = useState<{ report?: WalletReport; error?: string }>({});
  const load = useCallback(async (signal?: AbortSignal) => {
    setState({});
    try {
      const r = await fetch(`/api/check?address=${address}`, { signal });
      const body = await r.json();
      setState(r.ok ? { report: body } : { error: body.error });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setState({ error: "We couldn't connect. Check your internet, then try again." });
    }
  }, [address]);
  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);

  const { report, error } = state;
  if (error) return <section className="center"><Mark inside ring="#3A4060" ball="#FF7AB6" size={120} /><h1 className="small">That didn&apos;t work</h1><p>{error}</p><div className="row"><button type="button" className="primary" onClick={() => load()}>Try again</button><Link className="secondary" href="/check">Use another wallet</Link></div></section>;
  if (!report) return <section className="center" role="status"><Mark busy ring="#4D6BFF" ball="#FFB3D4" size={140} /><h1 className="small">Checking {short(address)}</h1><p>Reading every deposit, withdrawal and fee. This can take up to a minute.</p></section>;
  if (!report.totalFound) return <section className="center"><Mark inside ring="#4D6BFF" ball="#FFB3D4" size={120} /><h1 className="small">No liquidity positions found</h1><p>We looked for Uniswap v3 and v4 positions on Robinhood Chain in {short(address)}. Positions staked in another app won&apos;t show up here yet.</p><div className="row"><Link className="primary" href="/check">Check another wallet</Link><Link className="secondary" href="/example">See an example</Link></div></section>;
  return <Report report={report} />;
}
