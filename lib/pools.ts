import type { Address, Hex } from "viem";
import { stateViewAbi, v3PoolAbi } from "./abis";
import { many, safe } from "./check";
import { config } from "./config";

export type Pool = {
  address: string;
  version: "v3" | "v4";
  base: { address: string; symbol: string; name: string };
  quote: { address: string; symbol: string };
  image: string | null;
  priceUsd: number;
  change: { h1: number | null; h6: number | null; h24: number | null };
  volume24: number;
  liquidity: number;
  txns24: number;
  ageDays: number;
  feePct: number | null;
  fees24: number | null;
  apr: number | null;
  /** Percent of a position gained or lost versus holding over 24 hours, full range. */
  hold: { score: number; fees: number; price: number } | null;
  stock: boolean;
  url: string;
};
export type PoolsData = { pools: Pool[]; ethPrice: number | null; updatedAt: number };

type Pair = {
  dexId: string; labels?: string[]; pairAddress: string; url: string;
  baseToken: { address: string; name: string; symbol: string }; quoteToken: { address: string; name: string; symbol: string };
  priceUsd?: string; volume?: { h24?: number }; priceChange?: { h1?: number; h6?: number; h24?: number };
  liquidity?: { usd?: number }; txns?: { h24?: { buys: number; sells: number } }; pairCreatedAt?: number; info?: { imageUrl?: string };
};

const API = "https://api.dexscreener.com/token-pairs/v1/robinhood/";
const SEARCH = "https://api.dexscreener.com/latest/dex/search?q=";
// Tokenised stocks and ETFs are named in a few ways on Robinhood Chain.
const STOCK_SEARCHES = ["Robinhood Token", "Tokenized Stock Robinhood", "Tokenized ETF Robinhood"];
const STOCK_NAME = /robinhood token|tokeni[sz]ed (stock|etf)/i;
const cleanName = (n: string) => n.replace(/\s*•\s*Robinhood Token/i, "").replace(/\s*Tokeni[sz]ed (Stock|ETF)\s*\(Robinhood\)/i, "").trim();
const QUOTES = [config.weth, config.usdg, "0x0000000000000000000000000000000000000000"];
const MIN_LIQUIDITY = 10_000;
const isEth = (a: string) => a.toLowerCase() === config.weth.toLowerCase() || /^0x0{40}$/i.test(a);
const isUsd = (a: string) => a.toLowerCase() === config.usdg.toLowerCase();

/** Value lost by a full-range position versus holding, for a price ratio change r. */
export const divergence = (r: number) => 2 * Math.sqrt(r) / (1 + r) - 1;

async function fetchPairs(token: string): Promise<Pair[]> {
  const r = await fetch(API + token, { headers: { accept: "application/json" }, next: { revalidate: 120 }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`pairs ${r.status}`);
  return r.json();
}

async function searchPairs(q: string): Promise<Pair[]> {
  const r = await fetch(SEARCH + encodeURIComponent(q), { headers: { accept: "application/json" }, next: { revalidate: 120 }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`search ${r.status}`);
  const j = await r.json() as { pairs?: (Pair & { chainId: string })[] };
  return (j.pairs ?? []).filter((p) => p.chainId === "robinhood");
}

async function feeTiers(pairs: Pair[]): Promise<Map<string, number | null>> {
  const calls = pairs.map((p) => p.pairAddress.length === 66
    ? { address: config.v4StateView, abi: stateViewAbi, functionName: "getSlot0", args: [p.pairAddress as Hex] }
    : { address: p.pairAddress as Address, abi: v3PoolAbi, functionName: "fee" });
  const out = new Map<string, number | null>();
  try {
    const r = await many(calls);
    pairs.forEach((p, i) => {
      if (r[i].status !== "success") return out.set(p.pairAddress, null);
      const raw = Number(p.pairAddress.length === 66 ? (r[i].result as unknown[])[3] : r[i].result);
      // A dynamic fee changes trade by trade, so there is no single rate to show.
      out.set(p.pairAddress, raw & 0x800000 || raw === 0 || raw > 1_000_000 ? null : raw / 10_000);
    });
  } catch (e) { console.warn("fee tiers unavailable:", safe(e)); }
  return out;
}

let cache: { at: number; data: Promise<PoolsData> } | null = null;
export function getPools(): Promise<PoolsData> {
  if (!cache || Date.now() - cache.at > 120_000) {
    const data = load().catch((e) => { cache = null; throw e; });
    cache = { at: Date.now(), data };
  }
  return cache.data;
}

async function load(): Promise<PoolsData> {
  const lists = await Promise.allSettled([...QUOTES.map(fetchPairs), ...STOCK_SEARCHES.map(searchPairs)]);
  const all = lists.flatMap((l) => (l.status === "fulfilled" ? l.value : []));
  if (!all.length) throw new Error("no pool data");
  const seen = new Set<string>();
  const pairs = all.filter((p) => {
    const key = p.pairAddress.toLowerCase();
    if (seen.has(key) || p.dexId !== "uniswap" || !(p.labels ?? []).some((l) => l === "v3" || l === "v4")) return false;
    seen.add(key);
    return (p.liquidity?.usd ?? 0) >= MIN_LIQUIDITY && (p.volume?.h24 ?? 0) > 0;
  });
  // ETH's own move, taken from the deepest ETH / USDG pair.
  const ethPair = all.filter((p) => isEth(p.baseToken.address) && isUsd(p.quoteToken.address)).sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
  const ethChange = ethPair?.priceChange?.h24 ?? null;
  const fees = await feeTiers(pairs);
  const now = Date.now();
  const pools = pairs.map((p): Pool => {
    const liquidity = p.liquidity?.usd ?? 0, volume24 = p.volume?.h24 ?? 0;
    const feePct = fees.get(p.pairAddress) ?? null;
    const fees24 = feePct === null ? null : volume24 * feePct / 100;
    const feeYield = fees24 === null || liquidity <= 0 ? null : fees24 / liquidity;
    // Washed volume can claim more fees than a pool could earn; such numbers are not shown.
    const sane = feeYield !== null && feeYield < 0.5;
    const quoteChange = isUsd(p.quoteToken.address) ? 0 : isEth(p.quoteToken.address) ? ethChange : null;
    const baseChange = p.priceChange?.h24 ?? null;
    let hold: Pool["hold"] = null;
    if (sane && quoteChange !== null && baseChange !== null) {
      const r = (1 + baseChange / 100) / (1 + quoteChange / 100);
      const price = divergence(r) * 100, feesPart = feeYield! * 100;
      hold = { score: feesPart + price, fees: feesPart, price };
    }
    // Show the trading token first: USDG/ETH reads better as ETH/USDG.
    const flip = isUsd(p.baseToken.address) && isEth(p.quoteToken.address);
    const stock = STOCK_NAME.test(p.baseToken.name) || STOCK_NAME.test(p.quoteToken.name);
    return {
      address: p.pairAddress, version: p.pairAddress.length === 66 ? "v4" : "v3",
      base: flip ? { address: p.quoteToken.address, symbol: "ETH", name: "Ether" } : { address: p.baseToken.address, symbol: p.baseToken.symbol, name: cleanName(p.baseToken.name) },
      quote: flip ? { address: p.baseToken.address, symbol: "USDG" } : { address: p.quoteToken.address, symbol: p.quoteToken.symbol === "WETH" ? "ETH" : p.quoteToken.symbol },
      image: flip ? null : p.info?.imageUrl ?? null, priceUsd: flip ? Number(ethPair?.priceUsd ?? 0) : Number(p.priceUsd ?? 0),
      change: flip ? { h1: ethPair?.priceChange?.h1 ?? null, h6: ethPair?.priceChange?.h6 ?? null, h24: ethChange } : { h1: p.priceChange?.h1 ?? null, h6: p.priceChange?.h6 ?? null, h24: baseChange },
      volume24, liquidity, txns24: (p.txns?.h24?.buys ?? 0) + (p.txns?.h24?.sells ?? 0),
      ageDays: p.pairCreatedAt ? Math.max(0, Math.floor((now - p.pairCreatedAt) / 864e5)) : 0,
      feePct, fees24: sane ? fees24 : null, apr: sane ? feeYield! * 365 * 100 : null, hold, stock, url: p.url,
    };
  }).sort((a, b) => b.volume24 - a.volume24);
  return { pools, ethPrice: ethPair ? Number(ethPair.priceUsd) : null, updatedAt: now };
}
