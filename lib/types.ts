import type { Result } from "./math";

export type PositionReport = {
  id: string;
  version: "v3" | "v4";
  symbol0: string;
  symbol1: string;
  feePct: number;
  status: "in range" | "out of range" | "closed" | "moved";
  openedAt: number;
  result: Result | null;
  /** Why there is no result, in plain words. */
  problem?: string;
};
export type WalletReport = {
  address: string;
  checkedAt: number;
  totalFound: number;
  positions: PositionReport[];
  total: Result | null;
};
