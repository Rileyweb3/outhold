import { CopyCA } from "@/components/CopyCA";
import { Mark } from "@/components/Mark";
import { Shell } from "@/components/Shell";
import { OUTH } from "@/lib/token";

export const metadata = { title: "$OUTH" };
export default function Page() {
  return (
    <Shell>
      <section className="wrap block tokenpage">
        <div className="coin"><Mark ring="#fff" ball="#FFB3D4" /></div>
        <div><p className="kicker"><span className="dot" />Live on Robinhood Chain</p><h1>$OUTH</h1><p className="lead">The Outhold token. Your pass to Outhold Pro, private leagues and voting on which pools feature each League season.</p><CopyCA address={OUTH} /><p className="note">This is the only official address. Always check it matches before you buy.</p><ul className="uses"><li><b>Unlock Pro</b> Hold it for every alert and your full history</li><li><b>Pay monthly</b> Rather spend than hold? Pay for a Pro month</li><li><b>Private leagues</b> Communities run their own play-money contests</li><li><b>Vote</b> Holders pick the pools in each League season</li></ul><p className="note">Pro, alerts and the League roll out next. The Checker, pools and Hold Score stay free.</p></div>
      </section>
    </Shell>
  );
}
