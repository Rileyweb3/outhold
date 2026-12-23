/* eslint-disable @next/next/no-img-element */
export function TokenIcon({ src, symbol, size = 40 }: { src: string | null; symbol: string; size?: number }) {
  return src
    ? <img className="ticon" src={src} alt="" width={size} height={size} loading="lazy" />
    : <span className="ticon blank" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>{symbol.slice(0, 2)}</span>;
}
