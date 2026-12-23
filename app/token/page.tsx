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
        <div><p className="kicker"><span className="dot" />Live on Robinhood Chain</p><h1>$OUTH</h1><p className="lead">The Outhold token. The product is live, and so is the token. Now we build for the long term.</p><CopyCA address={OUTH} /><p className="note">This is the only official address. Always check it matches before you buy.</p></div>
      </section>
    </Shell>
  );
}
