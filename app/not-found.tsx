import Link from "next/link";
import { Mark } from "@/components/Mark";
import { Shell } from "@/components/Shell";
export default function NotFound() {
  return <Shell><section className="center"><Mark inside ring="#1F3DFF" ball="#FF6FAE" size={120} /><h1 className="small">Nothing here</h1><p>The link may be wrong, or the wallet address isn&apos;t complete.</p><Link className="primary" href="/">Check a wallet</Link></section></Shell>;
}
