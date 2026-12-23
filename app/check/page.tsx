import { Mark } from "@/components/Mark";
import { Shell } from "@/components/Shell";
import { WalletForm } from "@/components/WalletForm";

export const metadata = { title: "My LP" };
export default function Page() {
  return (
    <Shell>
      <section className="hero2 checkhero"><div className="wrap">
        <div className="herot"><p className="kicker"><span className="dot" />My LP</p><h1>Are you beating <em>holding?</em></h1><p className="lead">Paste your wallet. We read every deposit, withdrawal and fee on Robinhood Chain and give you one straight answer.</p><WalletForm /></div>
        <Mark ring="#3D5AFE" ball="#FFB3D4" />
      </div></section>
    </Shell>
  );
}
