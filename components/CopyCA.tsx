"use client";
import { useState } from "react";

export function CopyCA({ address }: { address: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="ca">
      <span className="calabel">Contract address</span>
      <code>{address}</code>
      <div className="row">
        <button type="button" className="primary" onClick={copy}>{done ? "Copied" : "Copy address"}</button>
        <a className="secondary" href={`https://robinhoodchain.blockscout.com/token/${address}`} target="_blank" rel="noreferrer">View on explorer</a>
      </div>
      <p role="status" className="sr">{done ? "Address copied" : ""}</p>
    </div>
  );
}
