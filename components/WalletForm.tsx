"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Provider = { request: (a: { method: string }) => Promise<string[]> };
type Wallet = { info: { uuid: string; name: string; icon: string }; provider: Provider };
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function WalletForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onWallet = (e: Event) => {
      const w = (e as CustomEvent<Wallet>).detail;
      setWallets((list) => (list.some((x) => x.info.uuid === w.info.uuid) ? list : [...list, w]));
    };
    window.addEventListener("eip6963:announceProvider", onWallet);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    return () => window.removeEventListener("eip6963:announceProvider", onWallet);
  }, []);

  const go = (address: string) => router.push(`/w/${address}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = value.trim();
    if (ADDRESS.test(a)) go(a);
    else setError(a ? "That address isn't complete. It starts with 0x and has 42 characters." : "Paste a wallet address first.");
  };
  const connect = async (p: Provider) => {
    setError("");
    try {
      const [a] = await p.request({ method: "eth_requestAccounts" });
      dialog.current?.close();
      if (a) go(a);
    } catch (e) {
      dialog.current?.close();
      setError((e as { code?: number }).code === 4001 ? "You closed the wallet request. You can paste your address instead." : "Your wallet didn't answer. Open it and try again, or paste your address.");
    }
  };
  const pick = () => {
    const legacy = (window as unknown as { ethereum?: Provider }).ethereum;
    if (wallets.length === 1) return connect(wallets[0].provider);
    if (!wallets.length && legacy) return connect(legacy);
    dialog.current?.showModal();
  };

  return (
    <div className="walletform">
      <form onSubmit={submit} noValidate>
        <label htmlFor="address">Wallet address</label>
        <div className="field">
          <input id="address" name="address" placeholder="0x…" autoComplete="off" autoCapitalize="none" spellCheck={false} value={value} aria-invalid={!!error} aria-describedby="address-note" onChange={(e) => { setValue(e.target.value); setError(""); }} />
          <button type="submit" className="primary">Check</button>
        </div>
      </form>
      <button type="button" className="textbtn" onClick={pick}>or connect your wallet</button>
      <p id="address-note" className={error ? "error" : "note"} role={error ? "alert" : undefined}>{error || "Free, no sign-up. We only read public data and can't touch your funds."}</p>
      <dialog ref={dialog} aria-labelledby="wallet-title">
        <h2 id="wallet-title">{wallets.length ? "Choose a wallet" : "No wallet found here"}</h2>
        {wallets.length ? (
          <ul className="wallets">{wallets.map((w) => (
            // eslint-disable-next-line @next/next/no-img-element
            <li key={w.info.uuid}><button type="button" onClick={() => connect(w.provider)}>{w.info.icon.startsWith("data:image/") && <img src={w.info.icon} alt="" width={32} height={32} />}{w.info.name}</button></li>
          ))}</ul>
        ) : (
          <p>On a phone, open this site inside your wallet app&apos;s browser. On a computer, install a wallet extension. You can also just paste your address, which gives the same result.</p>
        )}
        <button type="button" className="secondary" onClick={() => dialog.current?.close()}>Close</button>
      </dialog>
    </div>
  );
}
