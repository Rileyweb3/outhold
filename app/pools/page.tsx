import { PoolsTable } from "@/components/PoolsTable";
import { Shell } from "@/components/Shell";
import { getPools } from "@/lib/pools";

export const revalidate = 120;
export const metadata = { title: "Pools" };
export default async function Page() {
  let pools: Awaited<ReturnType<typeof getPools>>["pools"] = [];
  try { pools = (await getPools()).pools; } catch { /* shown below */ }
  return (
    <Shell>
      <section className="wrap block pagehead">
        <h1 className="h2">Pools on Robinhood Chain</h1>
        <p className="note">Uniswap v3 and v4 pools with at least $10K liquidity. Updated every 2 minutes.</p>
        {pools.length ? <PoolsTable pools={pools} /> : <p className="empty">Pool data is taking a moment to load. Refresh in a minute.</p>}
      </section>
    </Shell>
  );
}
