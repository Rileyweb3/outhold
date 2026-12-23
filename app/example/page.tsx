import Link from "next/link";
import { Ledger, Verdict } from "@/components/Results";
import { Shell } from "@/components/Shell";
import { example } from "@/lib/example";

export const metadata = { title: "Example result" };
export default function Page() {
  return <Shell><Verdict r={example.total!} caption="" share={false} example /><section className="wrap report"><div><h2>How we got there</h2><Ledger r={example.total!} /></div><div><h2>The story</h2><p>Someone put $1,000 into an ETH / USDG pool, half in each. ETH rose 21%. Holding would have left them with $1,105.</p><p>The pool sold some of their ETH on the way up, which cost $5. They earned $22 in fees and paid $1 in gas, so they finished $16 ahead.</p><p><Link className="primary" href="/check">Check your wallet</Link></p></div></section></Shell>;
}
