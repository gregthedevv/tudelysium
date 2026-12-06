import { site } from "../config/site";

const { locale, currency } = site.brand;

export function money(v: number, opts: { compact?: boolean; decimals?: number; sign?: boolean } = {}) {
  const { compact = false, decimals, sign = false } = opts;
  const abs = Math.abs(v);
  let s: string;
  if (compact) {
    const units: [number, string][] = [
      [1e9, "B"],
      [1e6, "M"],
      [1e3, "K"],
    ];
    const u = units.find(([n]) => abs >= n);
    s = u
      ? `$${(abs / u[0]).toFixed(decimals ?? (abs / u[0] >= 100 ? 1 : 2))}${u[1]}`
      : `$${abs.toFixed(decimals ?? 0)}`;
  } else {
    s = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: decimals ?? 0,
      maximumFractionDigits: decimals ?? 0,
    }).format(abs);
  }
  const neg = v < 0;
  if (neg) return `−${s}`;
  return sign ? `+${s}` : s;
}

export const num = (v: number, decimals = 0) =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);

export function pct(v: number, opts: { decimals?: number; sign?: boolean } = {}) {
  const { decimals = 1, sign = true } = opts;
  const s = `${Math.abs(v * 100).toFixed(decimals)}%`;
  if (v < 0) return `−${s}`;
  return sign ? `+${s}` : s;
}

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
