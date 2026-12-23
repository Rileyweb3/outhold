import { createPublicClient, decodeEventLog, encodeEventTopics, http, isAddressEqual, pad, parseEventLogs, toHex, zeroAddress, type Address, type Hex, type PublicClient, type TransactionReceipt } from "viem";
import { robinhood } from "viem/chains";
import { erc20Abi, erc721Transfer, stateViewAbi, v3Events, v3ManagerAbi, v3PoolAbi, v3PoolMint, v4Events, v4ManagerAbi } from "./abis";
import { config, isLocal, logsRpcUrl, MAX_POSITIONS, rpcUrl } from "./config";
import { amountsForLiquidity, compareWithHolding, feeGrowthInside, feesFromGrowth, priceFromSqrt, type Ledger, type Pair, type Result } from "./math";
import type { PositionReport, WalletReport } from "./types";

const opts = { batch: { batchSize: 10, wait: 10 }, retryCount: 6, retryDelay: 500, timeout: 20_000 } as const;

/** Error text that is safe to log: no addresses, so no keys. */
export const safe = (e: unknown) => { const x = e as { shortMessage?: string; message?: string; details?: string }; return `${(x.shortMessage ?? x.message ?? String(e)).split("\n")[0]} ${x.details ?? ""}`.replace(/https?:\/\/\S+/g, "[url]").slice(0, 300); };
const client = createPublicClient({ chain: robinhood, transport: http(rpcUrl, opts) }) as PublicClient;
const logs = createPublicClient({ chain: robinhood, transport: http(logsRpcUrl, opts) }) as PublicClient;

// The public endpoint searches at most 10 million blocks per request and refuses batches of searches.
const SPAN = 9_000_000n;
const slow = createPublicClient({ chain: robinhood, transport: http(logsRpcUrl, { ...opts, batch: false, retryCount: 6, retryDelay: 700 }) }) as PublicClient;
async function chunked<T>(from: bigint, get: (from: bigint, to: bigint, via: PublicClient) => Promise<T[]>): Promise<T[]> {
  const end = await slow.getBlockNumber({ cacheTime: 0 });
  // Too many results or too wide a range: split the range in half and try again.
  const part = async (a: bigint, b: bigint, depth: number): Promise<T[]> => {
    try { return await get(a, b, slow); } catch (e) {
      const why = String((e as { details?: string }).details ?? "");
      if (depth > 14 || b - a < 2n || !/exceed|limit|range|too many/i.test(why)) throw e;
      const mid = (a + b) / 2n;
      return [...(await part(a, mid, depth + 1)), ...(await part(mid + 1n, b, depth + 1))];
    }
  };
  const ranges: [bigint, bigint][] = [];
  for (let a = from; a <= end; a += SPAN) ranges.push([a, a + SPAN - 1n > end ? end : a + SPAN - 1n]);
  const out: T[][] = [];
  for (let i = 0; i < ranges.length; i += 3) out.push(...(await Promise.all(ranges.slice(i, i + 3).map(([a, b]) => part(a, b, 0)))));
  return out.flat();
}

/** A message that is safe and useful to show to a visitor. */
export class PlainError extends Error {}

type Found = { version: "v3" | "v4"; id: bigint; moved: boolean; mintBlock: bigint; mintTx: Hex };
type PoolInfo = { token0: Address; token1: Address; fee: number; sqrtP: bigint; tick: number };
type Token = { symbol: string; decimals: number };

const add = (a: Pair, b: Pair): Pair => [a[0] + b[0], a[1] + b[1]];
const ZERO: Pair = [0n, 0n];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const many = (contracts: any[], blockNumber?: bigint): Promise<any[]> =>
  contracts.length ? client.multicall({ contracts, allowFailure: true, ...(blockNumber ? { blockNumber } : {}), ...(isLocal ? { deployless: true } : {}) } as never) as never : Promise.resolve([]);
const ok = <T,>(r: { status: string; result?: unknown }, what: string): T => {
  if (r.status !== "success") throw new Error(`Could not read ${what}`);
  return r.result as T;
};

const EXPLORER = process.env.EXPLORER_API || "https://robinhoodchain.blockscout.com/api/v2";
type Move = { from: Address; to: Address; id: bigint; block: bigint; logIndex: number; tx: Hex };

/** Every move of a position NFT into or out of the wallet, from the chain explorer's index. */
async function explorerMoves(wallet: Address, manager: Address): Promise<Move[]> {
  const out: Move[] = [];
  let next = "";
  for (let page = 0; page < 40; page++) {
    const r = await fetch(`${EXPLORER}/addresses/${wallet}/token-transfers?type=ERC-721&token=${manager}${next}`, { headers: { accept: "application/json", "user-agent": "Outhold/1.0 (+https://github.com/Rileyweb3/outhold)" }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`explorer ${r.status}`);
    const body = (await r.json()) as { items: { from: { hash: Address }; to: { hash: Address }; total: { token_id: string }; block_number: number; log_index: number; transaction_hash: Hex }[]; next_page_params: Record<string, string | number> | null };
    for (const i of body.items) out.push({ from: i.from.hash, to: i.to.hash, id: BigInt(i.total.token_id), block: BigInt(i.block_number), logIndex: i.log_index, tx: i.transaction_hash });
    if (!body.next_page_params) return out;
    next = "&" + new URLSearchParams(Object.entries(body.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return out;
}

/** Alchemy's Transfers API: the wallet's full NFT history in a few calls. */
async function alchemyMoves(wallet: Address, manager: Address): Promise<Move[]> {
  const out: Move[] = [];
  for (const side of ["toAddress", "fromAddress"] as const) {
    let pageKey: string | undefined;
    for (let page = 0; page < 20; page++) {
      const r = (await client.request({ method: "alchemy_getAssetTransfers" as never, params: [{ fromBlock: "0x0", toBlock: "latest", [side]: wallet, contractAddresses: [manager], category: ["erc721"], withMetadata: false, excludeZeroValue: false, maxCount: "0x3e8", ...(pageKey ? { pageKey } : {}) }] as never })) as { transfers: { from: Address; to: Address; erc721TokenId: Hex; blockNum: Hex; hash: Hex; uniqueId: string }[]; pageKey?: string };
      for (const t of r.transfers) out.push({ from: t.from, to: t.to, id: BigInt(t.erc721TokenId), block: BigInt(t.blockNum), logIndex: Number(t.uniqueId.split(":").pop()) || 0, tx: t.hash });
      if (!(pageKey = r.pageKey)) break;
    }
  }
  return out;
}

async function rpcMoves(wallet: Address, manager: Address): Promise<Move[]> {
  const get = (args: { from?: Address; to?: Address }) => chunked(0n, (fromBlock, toBlock, via) => via.getLogs({ address: manager, event: erc721Transfer, args, fromBlock, toBlock }));
  const logs = [...(await get({ to: wallet })), ...(await get({ from: wallet }))];
  return logs.map((l) => ({ from: l.args.from!, to: l.args.to!, id: l.args.tokenId!, block: l.blockNumber, logIndex: l.logIndex, tx: l.transactionHash }));
}

async function discover(wallet: Address): Promise<Found[]> {
  const managers = [["v3", config.v3Manager], ["v4", config.v4Manager]] as const;
  const groups = await Promise.all(managers.map(async ([version, address]) => {
    const sources = isLocal ? [rpcMoves] : [...(/alchemy\.com/.test(rpcUrl) ? [alchemyMoves] : []), explorerMoves, rpcMoves];
    let moves: Move[] | null = null;
    for (const source of sources) {
      try { moves = await source(wallet, address); break; } catch (e) { console.warn(source.name, "unavailable:", safe(e)); }
    }
    if (!moves) throw new Error("no history source answered");
    const seen = new Map<bigint, { last: Move; mint?: Move }>();
    for (const m of moves.sort((a, b) => Number(a.block - b.block) || a.logIndex - b.logIndex)) {
      const entry = seen.get(m.id) ?? { last: m };
      entry.last = m;
      if (m.from === zeroAddress || BigInt(m.from) === 0n) entry.mint = m;
      seen.set(m.id, entry);
    }
    return [...seen].map(([id, e]) => ({ version, address, id, ...e }));
  }));
  const newest = groups.flat().sort((a, b) => Number(b.last.block - a.last.block));
  const picked = newest.slice(0, MAX_POSITIONS);
  const found = await Promise.all(picked.map(async (p): Promise<Found> => {
    // Received from another wallet: look up where the position was first opened.
    let mint: { block: bigint; tx: Hex } | undefined = p.mint;
    if (!mint) {
      const l = (await chunked(0n, (fromBlock, toBlock, via) => via.getLogs({ address: p.address, event: erc721Transfer, args: { from: zeroAddress, tokenId: p.id }, fromBlock, toBlock })))[0];
      if (l) mint = { block: l.blockNumber, tx: l.transactionHash };
    }
    if (!mint) throw new Error("mint not found");
    const { from, to } = p.last;
    return { version: p.version, id: p.id, moved: isAddressEqual(from, wallet) && !isAddressEqual(to, wallet) && BigInt(to) !== 0n, mintBlock: mint.block, mintTx: mint.tx };
  }));
  return Object.assign(found, { total: newest.length });
}

const receiptOf = (cache: Map<Hex, Promise<TransactionReceipt>>, hash: Hex) => {
  if (!cache.has(hash)) cache.set(hash, client.getTransactionReceipt({ hash }));
  return cache.get(hash)!;
};

type Raw = { ledger: Omit<Ledger, "gasUsd">; pool: PoolInfo; liquidity: bigint; lower: number; upper: number; txs: Hex[] };

async function readV3(ids: Found[], receipts: Map<Hex, Promise<TransactionReceipt>>): Promise<Map<bigint, Raw | Error>> {
  const out = new Map<bigint, Raw | Error>();
  if (!ids.length) return out;
  const from = ids.reduce((m, i) => (i.mintBlock < m ? i.mintBlock : m), ids[0].mintBlock);
  const topics = v3Events.map((e) => encodeEventTopics({ abi: v3Events, eventName: e.name })[0]);
  type RawLog = { data: Hex; topics: [Hex, ...Hex[]]; transactionHash: Hex };
  const raw = await chunked(from, (a, b, via) => via.request({
    method: "eth_getLogs",
    params: [{ address: config.v3Manager, fromBlock: toHex(a), toBlock: toHex(b), topics: [topics as Hex[], ids.map((i) => pad(toHex(i.id), { size: 32 }))] }],
  }) as Promise<RawLog[]>);
  const live = await many(ids.map((i) => ({ address: config.v3Manager, abi: v3ManagerAbi, functionName: "positions", args: [i.id] })));

  await Promise.all(ids.map(async (item, n) => {
    try {
      const events = raw.filter((l) => BigInt(l.topics[1]) === item.id).map((l) => ({ ...decodeEventLog({ abi: v3Events, data: l.data, topics: l.topics }), tx: l.transactionHash }));
      let deposited = ZERO, withdrawn = ZERO, collected = ZERO;
      for (const e of events) {
        const amount: Pair = [e.args.amount0, e.args.amount1];
        if (e.eventName === "IncreaseLiquidity") deposited = add(deposited, amount);
        else if (e.eventName === "DecreaseLiquidity") withdrawn = add(withdrawn, amount);
        else collected = add(collected, amount);
      }
      // The pool and range come from the opening transaction, so closed positions work too.
      const opening = events.find((e) => e.eventName === "IncreaseLiquidity");
      if (!opening || opening.eventName !== "IncreaseLiquidity") throw new Error("no deposit found");
      const receipt = await receiptOf(receipts, opening.tx);
      const mint = parseEventLogs({ abi: v3PoolMint, logs: receipt.logs }).find((l) => isAddressEqual(l.args.owner, config.v3Manager) && l.args.amount === opening.args.liquidity && l.args.amount0 === opening.args.amount0);
      if (!mint) throw new Error("pool not found");
      const { tickLower: lower, tickUpper: upper } = mint.args;
      const call = (functionName: string, args: unknown[] = []) => ({ address: mint.address, abi: v3PoolAbi, functionName, args });
      const r = await many([call("token0"), call("token1"), call("fee"), call("slot0"), call("feeGrowthGlobal0X128"), call("feeGrowthGlobal1X128"), call("ticks", [lower]), call("ticks", [upper])]);
      const slot0 = ok<[bigint, number]>(r[3], "price");
      const pool: PoolInfo = { token0: ok(r[0], "token"), token1: ok(r[1], "token"), fee: ok(r[2], "fee"), sqrtP: slot0[0], tick: slot0[1] };

      let liquidity = 0n;
      let uncollected = ZERO;
      if (live[n].status === "success") {
        const p = live[n].result as readonly bigint[];
        liquidity = p[7];
        const lo = ok<bigint[]>(r[6], "range"), up = ok<bigint[]>(r[7], "range");
        const inside = feeGrowthInside(pool.tick, lower, upper, ok(r[4], "fees"), ok(r[5], "fees"), { out0: lo[2], out1: lo[3] }, { out0: up[2], out1: up[3] });
        uncollected = [p[10] + feesFromGrowth(inside[0], p[8], liquidity), p[11] + feesFromGrowth(inside[1], p[9], liquidity)];
      }
      // Withdrawn tokens sit in "owed" until collected, so fees = everything collected or owed, minus withdrawals.
      const fees: Pair = [collected[0] + uncollected[0] - withdrawn[0], collected[1] + uncollected[1] - withdrawn[1]];
      const nonNegative = (x: bigint) => (x < 0n ? 0n : x);
      out.set(item.id, { ledger: { deposited, withdrawn, inPool: amountsForLiquidity(liquidity, pool.sqrtP, lower, upper), fees: [nonNegative(fees[0]), nonNegative(fees[1])] }, pool, liquidity, lower, upper, txs: events.map((e) => e.tx) });
    } catch (e) { out.set(item.id, e as Error); }
  }));
  return out;
}

const NEEDS_HISTORY = "We couldn't load the full history of this position.";

async function readV4(item: Found, receipts: Map<Hex, Promise<TransactionReceipt>>, latest: bigint): Promise<Raw> {
  const salt = pad(toHex(item.id), { size: 32 });
  const mine = (l: { args: { sender: Address; salt: Hex } }) => isAddressEqual(l.args.sender, config.v4Manager) && l.args.salt === salt;
  const receipt = await receiptOf(receipts, item.mintTx);
  const first = parseEventLogs({ abi: v4Events, eventName: "ModifyLiquidity", logs: receipt.logs }).find(mine);
  if (!first) throw new PlainError("This position was opened empty, so there is nothing to compare.");
  const { id: poolId, tickLower: lower, tickUpper: upper } = first.args;
  const view = (functionName: string, args: unknown[]) => ({ address: config.v4StateView, abi: stateViewAbi, functionName, args });
  const infoCall = view("getPositionInfo", [poolId, config.v4Manager, lower, upper, salt]);
  type Info = readonly [bigint, bigint, bigint];
  const infoAt = async (block: bigint): Promise<Info> => {
    try { return ok<Info>((await many([infoCall], block))[0], "history"); } catch { throw new PlainError(NEEDS_HISTORY); }
  };
  const same = (a: Info, b: Info) => a.every((x, i) => x === b[i]);

  const now = await many([view("getSlot0", [poolId]), infoCall, view("getFeeGrowthInside", [poolId, lower, upper]), { address: config.v4Manager, abi: v4ManagerAbi, functionName: "poolKeys", args: [poolId.slice(0, 52)] }], latest);
  const [sqrtP, tick] = ok<[bigint, number]>(now[0], "price");
  const info = ok<Info>(now[1], "position");
  const growth = ok<[bigint, bigint]>(now[2], "fees");
  const key = ok<readonly [Address, Address, number, number, Address]>(now[3], "pool");
  // Some pools run custom code that can take a cut of deposits or withdrawals.
  if (BigInt(key[4]) & 0b11n) throw new PlainError("This pool uses custom rules we can't measure yet.");

  // Every change to a position updates its stored state, so searching the state finds each change.
  const states: { block: bigint; info: Info }[] = [{ block: item.mintBlock, info: await infoAt(item.mintBlock) }];
  const search = async (lo: bigint, a: Info, hi: bigint, b: Info): Promise<void> => {
    if (same(a, b)) return;
    if (states.length > 60) throw new PlainError("This position has too many changes to check here.");
    if (hi - lo === 1n) { states.push({ block: hi, info: b }); return; }
    const mid = (lo + hi) / 2n;
    const m = await infoAt(mid);
    await Promise.all([search(lo, a, mid, m), search(mid, m, hi, b)]);
  };
  await search(item.mintBlock, states[0].info, latest, info);
  states.sort((a, b) => Number(a.block - b.block));

  let deposited = ZERO, withdrawn = ZERO, fees = ZERO;
  const txs: Hex[] = [];
  const steps = await Promise.all(states.map(async (s) => {
    const inBlock = await client.getLogs({ address: config.v4PoolManager, events: v4Events, args: { id: poolId } as never, fromBlock: s.block, toBlock: s.block });
    const start = await many([view("getSlot0", [poolId])], s.block - 1n);
    const list = inBlock as unknown as { eventName: string; logIndex: number; transactionHash: Hex; args: { sender: Address; salt: Hex; liquidityDelta: bigint; sqrtPriceX96: bigint } }[];
    const list2 = list.sort((x, y) => x.logIndex - y.logIndex);
    let price = start[0].status === "success" ? (start[0].result as [bigint])[0] : 0n;
    const changes: { delta: bigint; price: bigint; tx: Hex }[] = [];
    for (const l of list2) {
      if (l.eventName === "Swap") price = l.args.sqrtPriceX96;
      else if (mine(l as never)) {
        // A pool created in this same block has no earlier price; use the price once the block ended.
        if (price === 0n) price = ok<[bigint]>((await many([view("getSlot0", [poolId])], s.block))[0], "price")[0];
        changes.push({ delta: l.args.liquidityDelta, price, tx: l.transactionHash });
      }
    }
    if (!changes.length) throw new PlainError(NEEDS_HISTORY);
    return changes;
  }));
  let liquidity = 0n;
  let last: Info | null = null;
  states.forEach((s, i) => {
    if (last) fees = add(fees, [feesFromGrowth(s.info[1], last[1], liquidity), feesFromGrowth(s.info[2], last[2], liquidity)]);
    for (const c of steps[i]) {
      const size = c.delta < 0n ? -c.delta : c.delta;
      const amounts = amountsForLiquidity(size, c.price, lower, upper);
      if (c.delta > 0n) deposited = add(deposited, amounts);
      else withdrawn = add(withdrawn, amounts);
      liquidity += c.delta;
      txs.push(c.tx);
    }
    last = s.info;
  });
  if (liquidity !== info[0]) throw new PlainError(NEEDS_HISTORY);
  fees = add(fees, [feesFromGrowth(growth[0], info[1], liquidity), feesFromGrowth(growth[1], info[2], liquidity)]);
  return { ledger: { deposited, withdrawn, inPool: amountsForLiquidity(liquidity, sqrtP, lower, upper), fees }, pool: { token0: key[0], token1: key[1], fee: key[2], sqrtP, tick }, liquidity, lower, upper, txs };
}

async function tokenInfo(addresses: Address[]): Promise<Map<string, Token>> {
  const map = new Map<string, Token>([[zeroAddress, { symbol: "ETH", decimals: 18 }]]);
  const list = [...new Set(addresses.map((a) => a.toLowerCase() as Address))].filter((a) => a !== zeroAddress);
  const r = await many(list.flatMap((address) => [{ address, abi: erc20Abi, functionName: "symbol" }, { address, abi: erc20Abi, functionName: "decimals" }]));
  list.forEach((a, i) => {
    if (r[i * 2 + 1].status !== "success") return;
    const symbol = r[i * 2].status === "success" ? String(r[i * 2].result).replace(/[^\x21-\x7e]/g, "").slice(0, 12) : "";
    map.set(a, { symbol: symbol || a.slice(0, 6), decimals: Number(r[i * 2 + 1].result) });
  });
  return map;
}

async function ethPrice(): Promise<number> {
  const r = await many([{ address: config.wethUsdgPool, abi: v3PoolAbi, functionName: "slot0" }, { address: config.wethUsdgPool, abi: v3PoolAbi, functionName: "token0" }]);
  const sqrtP = ok<[bigint]>(r[0], "ETH price")[0];
  const wethFirst = isAddressEqual(ok<Address>(r[1], "ETH price"), config.weth);
  return wethFirst ? priceFromSqrt(sqrtP, 18, 6) : 1 / priceFromSqrt(sqrtP, 6, 18);
}

export function sumResults(list: Result[]): Result | null {
  if (!list.length) return null;
  const t = list.reduce((a, r) => ({ held: a.held + r.held, have: a.have + r.have, priceEffect: a.priceEffect + r.priceEffect, fees: a.fees + r.fees, gas: a.gas + r.gas, net: a.net + r.net }), { held: 0, have: 0, priceEffect: 0, fees: 0, gas: 0, net: 0 });
  return { ...t, pct: t.held > 0 ? (t.net / t.held) * 100 : null };
}

export async function checkWallet(wallet: Address): Promise<WalletReport> {
  const found = (await discover(wallet)) as Found[] & { total: number };
  const base = { address: wallet, checkedAt: Date.now(), totalFound: found.total };
  if (!found.length) return { ...base, positions: [], total: null };

  const receipts = new Map<Hex, Promise<TransactionReceipt>>();
  const [eth, latest] = await Promise.all([ethPrice(), client.getBlockNumber()]);
  const v3 = await readV3(found.filter((f) => f.version === "v3"), receipts);
  const raws = await Promise.all(found.map(async (f): Promise<Raw | Error> => {
    if (f.version === "v3") return v3.get(f.id)!;
    try { return await readV4(f, receipts, latest); } catch (e) { return e as Error; }
  }));
  const tokens = await tokenInfo(raws.flatMap((r) => (r instanceof Error ? [] : [r.pool.token0, r.pool.token1])));
  const times = await Promise.all(found.map((f) => client.getBlock({ blockNumber: f.mintBlock }).then((b) => Number(b.timestamp) * 1000)));

  const anchor = (a: Address) => (isAddressEqual(a, config.usdg) ? 1 : a === zeroAddress || isAddressEqual(a, config.weth) ? eth : null);
  const positions = await Promise.all(found.map(async (f, i): Promise<PositionReport> => {
    const raw = raws[i];
    const head = { id: String(f.id), version: f.version, openedAt: times[i] };
    if (raw instanceof Error) {
      if (!(raw instanceof PlainError)) console.error("position", f.version, String(f.id), safe(raw));
      return { ...head, symbol0: "", symbol1: "", feePct: 0, status: f.moved ? "moved" : "closed", result: null, problem: raw instanceof PlainError ? raw.message : NEEDS_HISTORY };
    }
    const { pool } = raw;
    const t0 = tokens.get(pool.token0.toLowerCase()), t1 = tokens.get(pool.token1.toLowerCase());
    const status = f.moved ? "moved" : raw.liquidity === 0n ? "closed" : pool.tick >= raw.lower && pool.tick < raw.upper ? "in range" : "out of range";
    const info = { ...head, symbol0: t0?.symbol ?? "?", symbol1: t1?.symbol ?? "?", feePct: pool.fee & 0x800000 ? 0 : pool.fee / 10_000, status } as const;
    if (f.moved) return { ...info, result: null, problem: "You sent this position to another address, so it isn't counted." };
    const a0 = anchor(pool.token0), a1 = anchor(pool.token1);
    if (!t0 || !t1 || (a0 === null && a1 === null)) return { ...info, result: null, problem: "We couldn't find a reliable dollar price for these tokens." };
    const price = priceFromSqrt(pool.sqrtP, t0.decimals, t1.decimals);
    const usd1 = a1 ?? a0! / price;
    const usd0 = a0 ?? usd1 * price;
    const paid = await Promise.all([...new Set(raw.txs)].map(async (h) => {
      const r = await receiptOf(receipts, h);
      return isAddressEqual(r.from, wallet) ? Number(r.gasUsed * r.effectiveGasPrice) / 1e18 : 0;
    }));
    const result = compareWithHolding({ ...raw.ledger, gasUsd: paid.reduce((a, b) => a + b, 0) * eth }, { usd0, usd1, dec0: t0.decimals, dec1: t1.decimals });
    if (!Number.isFinite(result.net)) return { ...info, result: null, problem: "We couldn't find a reliable dollar price for these tokens." };
    return { ...info, result };
  }));
  return { ...base, positions, total: sumResults(positions.flatMap((p) => (p.result ? [p.result] : []))) };
}
