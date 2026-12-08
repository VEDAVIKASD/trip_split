import { check } from "./check";
export type Transfer = { from: string; to: string; amount: number };
const EXACT_SETTLEMENT_LIMIT = 8;
export function settlement(rows: { id: string; outstanding: number }[]) {
  const r = rows
      .filter((x) => x.outstanding)
      .sort((a, b) => a.id.localeCompare(b.id)),
    exact = r.length <= EXACT_SETTLEMENT_LIMIT,
    memo = new Map<string, Transfer[]>();
  function solve(v: number[]): Transfer[] {
    const key = v.join(",");
    const cached = memo.get(key);
    if (cached) return cached;
    const debt = v
        .map((x, i) => ({ x, i }))
        .filter((a) => a.x < 0)
        .sort((a, b) => a.x - b.x),
      credit = v
        .map((x, i) => ({ x, i }))
        .filter((a) => a.x > 0)
        .sort((a, b) => b.x - a.x);
    if (!debt.length) return [];
    let best: Transfer[] | undefined;
    for (const d of debt)
      for (const c of credit) {
        const n = Math.min(-d.x, c.x),
          next = [...v];
        next[d.i] += n;
        next[c.i] -= n;
        const plan = [
          { from: r[d.i].id, to: r[c.i].id, amount: n },
          ...solve(next),
        ];
        if (!best || plan.length < best.length) best = plan;
        if (!exact || best.length === Math.max(debt.length, credit.length)) {
          memo.set(key, best);
          return best;
        }
      }
    check(best, "Unbalanced ledger");
    memo.set(key, best);
    return best;
  }
  return { exact, plan: solve(r.map((x) => x.outstanding)) };
}
