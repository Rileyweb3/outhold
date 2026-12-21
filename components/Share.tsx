"use client";
import { useEffect, useRef, useState } from "react";
import { pct, usd } from "@/lib/format";
import type { Result } from "@/lib/math";

const W = 1200, H = 675;
function draw(canvas: HTMLCanvasElement, r: Result, caption: string, dollars: boolean, host: string) {
  const g = canvas.getContext("2d")!;
  const ahead = r.net >= 0;
  const c = ahead ? { bg: "#1F3DFF", fg: "#FFFFFF", ring: "#FFFFFF", ball: "#FFB3D4" } : { bg: "#FFB3D4", fg: "#0E1330", ring: "#0E1330", ball: "#1F3DFF" };
  const font = (weight: number, size: number) => { g.font = `${weight} ${size}px "Figtree Variable", system-ui, sans-serif`; };
  const mark = (x: number, y: number, s: number, inside: boolean) => {
    g.strokeStyle = c.ring; g.lineWidth = 16 * s; g.beginPath(); g.arc(x + 46 * s, y + 54 * s, 30 * s, 0, 7); g.stroke();
    g.fillStyle = c.ball; g.beginPath(); g.arc(x + (inside ? 46 : 83) * s, y + (inside ? 65 : 17) * s, 11 * s, 0, 7); g.fill();
  };
  g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  mark(645, 65, 5.4, !ahead);
  mark(64, 52, 0.52, false);
  g.fillStyle = c.fg; g.textBaseline = "alphabetic";
  font(800, 44); g.fillText("outhold", 126, 94);
  font(600, 42); g.fillText(ahead ? "I’m beating holding by" : "Holding is beating me by", 64, 268);
  const big = r.pct === null ? usd(Math.abs(r.net)) : pct(r.pct);
  let size = 184; font(800, size);
  while (g.measureText(big).width > 600) { size -= 6; font(800, size); }
  g.fillText(big, 56, 430);
  font(600, 32); g.fillText(caption + (dollars ? `, ${usd(r.net, true)}` : ""), 64, 510);
  font(500, 28); g.fillText(`Check yours at ${host}`, 64, 606);
}

export function Share({ result, caption }: { result: Result; caption: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const [dollars, setDollars] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!open) return;
    let live = true;
    Promise.all([500, 600, 800].map((w) => document.fonts.load(`${w} 40px "Figtree Variable"`))).catch(() => {}).then(() => { if (live && canvas.current) draw(canvas.current, result, caption, dollars, window.location.host); });
    return () => { live = false; };
  }, [open, dollars, result, caption]);

  const ahead = result.net >= 0;
  const words = `${ahead ? "I'm beating holding by" : "Holding is beating me by"} ${result.pct === null ? usd(Math.abs(result.net)) : pct(result.pct)}. Are you beating holding?`;
  const file = () => new Promise<File>((ok, no) => canvas.current!.toBlob((b) => (b ? ok(new File([b], "outhold-result.png", { type: "image/png" })) : no(new Error("no image"))), "image/png"));
  const save = async () => {
    const f = await file();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setNote("Image saved.");
  };
  const share = async () => {
    const f = await file();
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text: words }); } catch { /* closed */ } }
    else { await save(); setNote("Image saved. Add it to your post."); }
  };
  return (
    <>
      <button type="button" className="primary" onClick={() => { setOpen(true); setNote(""); dialog.current?.showModal(); }}>Share my result</button>
      <dialog ref={dialog} className="sharebox" aria-labelledby="share-title" onClose={() => setOpen(false)}>
        <h2 id="share-title">Share your result</h2>
        <canvas ref={canvas} width={W} height={H} role="img" aria-label={words} />
        <label className="check"><input type="checkbox" checked={dollars} onChange={(e) => setDollars(e.target.checked)} />Show the dollar amount</label>
        <div className="row">
          <button type="button" className="primary" onClick={share}>Share image</button>
          <button type="button" className="secondary" onClick={save}>Save image</button>
          <a className="secondary" target="_blank" rel="noreferrer" href={`https://x.com/intent/post?text=${encodeURIComponent(words)}&url=${encodeURIComponent(open ? window.location.origin : "")}`}>Post on X</a>
          <button type="button" className="textbtn" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p role="status" className="note">{note || "Your wallet address is never on the card."}</p>
      </dialog>
    </>
  );
}
