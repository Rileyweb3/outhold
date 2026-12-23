import Link from "next/link";
import { Mark } from "@/components/Mark";
import { Shell } from "@/components/Shell";
export default function NotFound() {
  return <Shell><section className="center"><Mark inside ring="#4D6BFF" ball="#FFB3D4" size={120} /><h1 className="small">Nothing here</h1><p>The link may be wrong, or the wallet address isn&apos;t complete.</p><Link className="primary" href="/">Go home</Link></section></Shell>;
}
