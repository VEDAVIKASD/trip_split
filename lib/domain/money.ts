import { check } from "./check";
export function precision(currency: string) {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}
export function units(s: string, c: string, zero = false) {
  const p = precision(c);
  check(
    new RegExp("^\\d+" + (p ? "(?:\\.\\d{1," + p + "})?" : "") + "$").test(s),
    "Enter a valid amount for " + c,
  );
  const [a, b = ""] = s.split(".");
  const n = Number(BigInt(a + b.padEnd(p, "0")));
  check(
    Number.isSafeInteger(n) && (zero ? n >= 0 : n > 0),
    "Amount is outside the allowed range",
  );
  return n;
}
export function decimal(n: number, c: string) {
  const p = precision(c),
    v = Math.abs(n)
      .toString()
      .padStart(p + 1, "0");
  return (n < 0 ? "-" : "") + (p ? v.slice(0, -p) + "." + v.slice(-p) : v);
}
export const money = (n: number, c: string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: c }).format(
    Number(decimal(n, c)),
  );
export function allocate(
  amount: number,
  ids: string[],
  exact?: Record<string, number>,
) {
  check(Number.isSafeInteger(amount) && amount > 0, "Enter a positive amount");
  const sorted = [...new Set(ids)].sort();
  check(
    sorted.length && sorted.length === ids.length,
    "Select distinct participants",
  );
  const a = BigInt(amount),
    n = BigInt(sorted.length);
  const shares = Object.fromEntries(
    sorted.map((id, i) => [
      id,
      exact ? exact[id] : Number(a / n + (BigInt(i) < a % n ? 1n : 0n)),
    ]),
  );
  check(
    Object.values(shares).every((v) => Number.isSafeInteger(v) && v >= 0) &&
      Object.values(shares).reduce((s, v) => s + BigInt(v), 0n) === a,
    "Exact shares must equal the expense total",
  );
  return shares as Record<string, number>;
}
