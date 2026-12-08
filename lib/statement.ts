import { Trip, Expense, eligible, balances, settlement } from "./domain";
import { contributed } from "./contributions";
export function explain(t: Trip, e: Expense, id: string) {
  const m = t.members.find((m) => m.id === id)!,
    included = e.participants.includes(id),
    paid = contributed(e.payments, id),
    share = e.shares[id] ?? 0,
    overridden = e.exceptions.includes(id);
  return {
    paid,
    share,
    net: paid - share,
    reason: overridden
      ? "Administrator override · " + e.override
      : included
        ? (e.kind === "fixed"
            ? "Assigned to this booking"
            : "Selected participant") +
          " · " +
          e.split +
          " split"
        : !eligible(m, e.at)
          ? e.at < m.joined
            ? "Expense occurred before joining"
            : "Expense occurred after departure"
          : "Eligible, excluded from this allocation",
    eligible: eligible(m, e.at),
  };
}
export function snapshot(t: Trip) {
  const rows = balances(t),
    spent = t.expenses.reduce((s, e) => s + e.amount, 0);
  return {
    rows,
    spent,
    budget: t.budget === null ? null : t.budget - spent,
    plan: settlement(rows).plan,
  };
}
