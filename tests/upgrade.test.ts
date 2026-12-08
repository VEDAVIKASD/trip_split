import { expect, test } from "vitest";
import {
  demo,
  saveExpense,
  balances,
  confirmPayment,
  reversePayment,
  settlement,
  allocate,
  uid,
} from "../lib/domain";
import { contributed, primaryPlan } from "../lib/contributions";
import { validate } from "../lib/repository";
import { startWalk, walkAction } from "../lib/walkthrough";
function fixture(paid: number[], used = [250, 250, 250, 250]) {
  const t = demo(),
    ids = t.members.map((m) => m.id),
    e = {
      ...t.expenses[2],
      amount: 100000,
      payments: paid.flatMap((n, i) =>
        n ? [{ memberId: ids[i], amountMinor: n * 100 }] : [],
      ),
      participants: ids.filter((_, i) => used[i] > 0),
      shares: Object.fromEntries(
        ids.flatMap((id, i) => (used[i] > 0 ? [[id, used[i] * 100]] : [])),
      ),
      split: "exact" as const,
    };
  t.expenses = [];
  saveExpense(t, e, t.admin);
  return { t, e, ids };
}
test.each([
  [
    [700, 300],
    [250, 250, 250, 250],
    [450, 50, -250, -250],
  ],
  [
    [900, 100],
    [250, 250, 250, 250],
    [650, -150, -250, -250],
  ],
  [
    [750, 250],
    [250, 250, 250, 250],
    [500, 0, -250, -250],
  ],
  [
    [250, 250, 250, 250],
    [250, 250, 250, 250],
    [0, 0, 0, 0],
  ],
  [[1000], [0, 500, 500, 0], [1000, -500, -500, 0]],
  [
    [700, 300],
    [400, 100, 350, 150],
    [300, 200, -350, -150],
  ],
  [
    [500, 500],
    [550, 150, 150, 150],
    [-50, 350, -150, -150],
  ],
])("contribution and consumption ledgers %j", (p, c, n) => {
  const { t, e, ids } = fixture(p, c),
    rows = balances(t);
  expect(rows.map((m) => m.net / 100)).toEqual(n);
  for (const transfers of [
    settlement(rows).plan,
    primaryPlan(e.payments, e.shares),
  ]) {
    const rest = Object.fromEntries(ids.map((id, i) => [id, n[i] * 100]));
    for (const x of transfers) {
      expect(x.amount).toBeGreaterThan(0);
      expect(x.from).not.toBe(x.to);
      rest[x.from] += x.amount;
      rest[x.to] -= x.amount;
    }
    expect(Object.values(rest)).toEqual([0, 0, 0, 0]);
  }
});
test("primary payer forwards the second contributor’s surplus", () => {
  const { e, ids } = fixture([700, 300]);
  const p = primaryPlan(e.payments, e.shares);
  expect(p).toContainEqual({ from: ids[0], to: ids[1], amount: 5000 });
  expect(p).toHaveLength(3);
});
test.each(["duplicate", "empty", "under", "over", "unknown", "negative"])(
  "rejects %s funding",
  (k) => {
    const { t, e } = fixture([700, 300]);
    if (k === "duplicate") e.payments[1].memberId = e.payments[0].memberId;
    if (k === "empty") e.payments = [];
    if (k === "unknown") e.payments[0].memberId = uid();
    if (k === "over") e.payments[0].amountMinor++;
    if (k === "under") e.payments[0].amountMinor--;
    if (k === "negative") e.payments[0].amountMinor = -1;
    expect(() => saveExpense(t, e, t.admin)).toThrow();
  },
);
test("migrates old single payers without altering historical allocation", () => {
  const t = demo(),
    raw = JSON.parse(JSON.stringify(t));
  raw.version = 1;
  for (const e of raw.expenses) {
    e.payer = e.payments[0].memberId;
    delete e.payments;
  }
  expect(validate(raw)).toEqual(t);
});
test("reversal keeps ledger history and is idempotency guarded", () => {
  const { t } = fixture([700, 300]),
    original = balances(t);
  confirmPayment(t, settlement(original).plan[0], t.admin);
  reversePayment(t, t.payments[0].id, t.admin);
  expect(t.payments[0].status).toBe("reversed");
  expect(balances(t)).toEqual(original);
  expect(() => reversePayment(t, t.payments[0].id, t.admin)).toThrow();
});
test("editing after settlement preserves the actual payment", () => {
  const { t, e } = fixture([700, 300]);
  confirmPayment(t, settlement(balances(t)).plan[0], t.admin);
  const ledger = structuredClone(t.payments);
  [e.payments[0].amountMinor, e.payments[1].amountMinor] = [50000, 50000];
  saveExpense(t, e, t.admin);
  expect(t.payments).toEqual(ledger);
  for (const p of settlement(balances(t)).plan) confirmPayment(t, p, t.admin);
  expect(balances(t).every((r) => r.outstanding === 0)).toBe(true);
});
test("walkthrough reproduces official demo before adding the separate shared bill", () => {
  const t = startWalk();
  for (let i = 0; i < 4; i++) walkAction(t, t.admin);
  expect(balances(t).map((x) => x.net)).toEqual([
    490000, -170000, -290000, -30000,
  ]);
  walkAction(t, t.admin);
  expect(t.expenses.reduce((s, e) => s + e.amount, 0)).toBe(1360000);
});
