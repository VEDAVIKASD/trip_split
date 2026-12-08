export type Contribution = { memberId: string; amountMinor: number };
export function validateContributions(
  rows: Contribution[],
  total: number,
  allowed: string[],
) {
  if (!rows.length || new Set(rows.map((r) => r.memberId)).size !== rows.length)
    throw Error("Choose distinct payment contributors");
  let sum = 0n;
  for (const r of rows) {
    if (
      !allowed.includes(r.memberId) ||
      !Number.isSafeInteger(r.amountMinor) ||
      r.amountMinor <= 0
    )
      throw Error("Every payer needs a positive contribution");
    sum += BigInt(r.amountMinor);
  }
  if (sum !== BigInt(total))
    throw Error("Contributions must equal the bill total");
}
export const contributed = (rows: Contribution[], id: string) =>
  rows.find((p) => p.memberId === id)?.amountMinor ?? 0;
export function primaryPlan(
  rows: Contribution[],
  shares: Record<string, number>,
) {
  const primary = [...rows].sort(
    (a, b) =>
      b.amountMinor - a.amountMinor || a.memberId.localeCompare(b.memberId),
  )[0].memberId;
  return [...new Set([...Object.keys(shares), ...rows.map((r) => r.memberId)])]
    .sort()
    .filter((id) => id !== primary)
    .flatMap((id) => {
      const n = contributed(rows, id) - (shares[id] ?? 0);
      return n
        ? [
            {
              from: n < 0 ? id : primary,
              to: n < 0 ? primary : id,
              amount: Math.abs(n),
            },
          ]
        : [];
    })
    .sort((a, b) => Number(a.from === primary) - Number(b.from === primary));
}
