export const usd = (n: number, sign = false) => {
  const a = Math.abs(n);
  const s = a > 0 && a < 0.01 ? "<$0.01" : "$" + a.toLocaleString("en-US", { minimumFractionDigits: a < 1000 ? 2 : 0, maximumFractionDigits: a < 1000 ? 2 : 0 });
  if (a < 0.005) return a === 0 ? "$0.00" : sign ? (n < 0 ? "−" : "+") + s : s;
  return (n < 0 ? "−" : sign ? "+" : "") + s;
};
export const pct = (n: number) => { const a = Math.abs(n); return a > 0 && a < 0.1 ? "<0.1%" : a.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: a >= 1000 ? 0 : 1 }) + "%"; };
export const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
export const age = (from: number, to: number) => { const d = Math.floor((to - from) / 864e5); return d < 1 ? "today" : d === 1 ? "1 day ago" : `${d} days ago`; };
export const compact = (n: number) => "$" + (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : n.toFixed(0));
export const signed = (n: number, digits = 2) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(digits) + "%";
export const aprText = (n: number) => (n >= 10_000 ? (n / 1000).toFixed(1) + "K%" : n.toFixed(n >= 100 ? 0 : 1) + "%");
