import { isAddress, type Address } from "viem";
import { checkWallet } from "@/lib/check";
import type { WalletReport } from "@/lib/types";

export const maxDuration = 120;
const TTL = 60_000;
const cache = new Map<string, { at: number; report: Promise<WalletReport> }>();

export async function GET(request: Request) {
  const address = (new URL(request.url).searchParams.get("address") ?? "").trim().toLowerCase();
  if (!isAddress(address)) return Response.json({ error: "That doesn't look like a wallet address. It should start with 0x and be 42 characters long." }, { status: 400 });
  let hit = cache.get(address);
  if (!hit || Date.now() - hit.at > TTL) {
    hit = { at: Date.now(), report: checkWallet(address as Address) };
    cache.set(address, hit);
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  try {
    return Response.json(await hit.report, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } });
  } catch (e) {
    cache.delete(address);
    console.error("check failed", (e as Error).message);
    return Response.json({ error: "Robinhood Chain is slow to answer right now. Give it a minute, then try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
