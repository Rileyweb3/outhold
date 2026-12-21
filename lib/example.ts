import type { Result } from "./math";
import type { WalletReport } from "./types";

const make = (held: number, priceEffect: number, fees: number, gas: number): Result => { const net = priceEffect + fees - gas; return { held, have: held + net, priceEffect, fees, gas, net, pct: (net / held) * 100 }; };
const a = make(1105, -5, 22, 1);
const day = 864e5, now = Date.UTC(2026, 11, 21);
export const example: WalletReport = { address: "example", checkedAt: now, totalFound: 1, total: a, positions: [{ id: "1", version: "v3", symbol0: "ETH", symbol1: "USDG", feePct: 0.05, status: "in range", openedAt: now - 12 * day, result: a }] };
