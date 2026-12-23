import { signed } from "@/lib/format";
/** The Hold Score as a number and a bar: right of centre beats holding, left loses to it. */
export function HoldBar({ score }: { score: number | null }) {
  if (score === null) return <span className="hold none" title="Not enough data">–</span>;
  const w = Math.min(50, Math.abs(score) * 25);
  return (
    <span className={"hold " + (score >= 0 ? "up" : "down")}>
      <b>{signed(score)}</b>
      <span className="track" aria-hidden><i style={score >= 0 ? { left: "50%", width: w + "%" } : { right: "50%", width: w + "%" }} /></span>
    </span>
  );
}
