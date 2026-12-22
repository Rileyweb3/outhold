import Link from "next/link";
import { Mark } from "@/components/Mark";
import { Ledger } from "@/components/Results";
import { Shell } from "@/components/Shell";
import { WalletForm } from "@/components/WalletForm";
import { CopyCA } from "@/components/CopyCA";
import { example } from "@/lib/example";

const faq = [
  ["What does “beating holding” mean?", "Supplying liquidity earns fees, but it also changes how many of each token you own as prices move. We compare what you have now with what you’d have if you had kept your original tokens in your wallet."],
  ["Which positions do you check?", "Uniswap v3 and v4 positions on Robinhood Chain, open or closed, including ones opened through other apps if the position sits in your wallet. Positions staked inside another app’s contract aren’t covered yet."],
  ["Can Outhold move my money?", "No. We read public data and nothing else. Connecting a wallet only shares your address with us. We never ask you to sign or approve a payment, and we’ll never ask for your seed phrase or private key."],
  ["How accurate is it?", "We read each deposit, withdrawal and fee from the chain, then value them all at current pool prices. Prices in very small pools can be unreliable. When we can’t measure a position fairly, we leave it out and tell you."],
];
export default function Home() {
  return (
    <Shell light>
      <section className="hero"><div className="wrap split">
        <div><h1>Are you beating holding?</h1><p className="lead">Your liquidity earns fees. Price moves can quietly take them back. Paste your wallet and see who’s winning.</p><WalletForm /></div>
        <Mark ring="#fff" ball="#FFB3D4" label="A ring with a ball that has jumped out ahead of it" />
      </div></section>

      <section className="wrap sample" id="how">
        <div><h2>One answer, with the working shown</h2><p>We add up the fees you earned, take off what price moves and gas cost you, and compare the total with doing nothing at all.</p><p><Link className="secondary" href="/example">See an example result</Link></p></div>
        <figure><figcaption>Example: $1,000 in an ETH / USDG pool, then ETH rises 21%</figcaption><Ledger r={example.total!} /><p className="answer">You’re ahead by <b>$16</b></p></figure>
      </section>

      <section className="next"><div className="wrap">
        <h2>Coming after the Checker</h2>
        <div className="two">
          <article><Mark inside ring="#fff" ball="#FFB3D4" size={72} /><h3>Guard</h3><p>A message when your position stops earning or falls behind holding, so you don’t have to keep looking.</p></article>
          <article><Mark ring="#fff" ball="#FFB3D4" size={72} /><h3>League</h3><p>A free weekly contest with play money and real pool prices. The highest score against holding wins.</p></article>
        </div>
      </div></section>

      <section className="token" id="token"><div className="wrap split">
        <div><p className="tag">Live on Robinhood Chain</p><h2>$OUTH</h2><p className="lead">The Outhold token. The product is live, and so is the token. Now we build for the long term.</p><CopyCA address="0xdB47567906c922BE090039774f6AAF01107aDd6D" /><p className="note">This is the only official address. Always check it matches before you buy.</p></div>
        <div className="coin"><Mark ring="#fff" ball="#FFB3D4" /></div>
      </div></section>

      <section className="wrap faq"><h2>Good to know</h2><div>{faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
    </Shell>
  );
}
