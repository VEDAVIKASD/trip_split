import { test, expect } from "vitest";
import {
  demo,
  allocate,
  units,
  balances,
  confirmPayment,
  eligible,
  saveExpense,
  deleteExpense,
  settlement,
  blankStop,
  reconcile,
  uid,
  authorize,
} from "../lib/domain";
import { LocalRepository } from "../lib/repository";
const fixture = () => {
  const t = demo();
  return { t, e: t.expenses[0], m: t.members[3] };
};
test("equal allocation", () =>
  expect(allocate(600, ["a", "b"])).toEqual({ a: 300, b: 300 }));
test("exact allocation and mismatch", () => {
  expect(allocate(400, ["a", "b"], { a: 50, b: 350 })).toEqual({
    a: 50,
    b: 350,
  });
  expect(() => allocate(400, ["a"], { a: 399 })).toThrow();
});
test("stable rounding independent of input order", () =>
  expect(allocate(10000, ["c", "b", "a"])).toEqual({
    a: 3334,
    b: 3333,
    c: 3333,
  }));
test.each(["0", "-2", "NaN", "Infinity", "0.001", "1e3", ""])(
  "reject invalid amount %s",
  (s) => expect(() => units(s, "INR")).toThrow(),
);
test("currency precision", () => {
  expect(units("5", "JPY")).toBe(5);
  expect(units("1.701", "KWD")).toBe(1701);
});
test("empty selection", () => expect(() => allocate(1, [])).toThrow());
test("late joiner", () => {
  const { e, m } = fixture();
  expect(eligible(m, e.at)).toBe(false);
});
test("early departure", () => {
  const { m } = fixture();
  expect(eligible({ ...m, left: m.joined }, "2026-12-05T00:00:00.000Z")).toBe(
    false,
  );
});
test("inclusive join", () => {
  const { m } = fixture();
  expect(eligible(m, m.joined)).toBe(true);
});
test("inclusive leave", () => {
  const { m } = fixture();
  expect(eligible({ ...m, left: m.joined }, m.joined)).toBe(true);
});
test("exception requires admin, confirmation and reason", () => {
  const { t, e, m } = fixture();
  const x = { ...e, id: uid(), participants: [m.id] };
  expect(() => saveExpense(t, x, t.members[1].id, true)).toThrow();
  expect(() => saveExpense(t, x, t.admin, true)).toThrow();
  x.override = "Included in reservation";
  expect(() => saveExpense(t, x, t.admin)).toThrow();
  saveExpense(t, x, t.admin, true);
  expect(x.exceptions).toEqual([m.id]);
});
test("selected subset", () => {
  const { t, e } = fixture();
  e.participants = [t.admin];
  saveExpense(t, e, t.admin);
  expect(e.shares).toEqual({ [t.admin]: e.amount });
});
test.each([true, false])("payer included %s", (include) => {
  const { t, e } = fixture();
  t.expenses = [];
  saveExpense(
    t,
    { ...e, participants: [include ? t.admin : t.members[1].id] },
    t.admin,
  );
  expect(balances(t)[0].net).toBe(include ? 0 : e.amount);
});
test("new member cannot inherit fixed costs", () => {
  const { t, e, m } = fixture();
  t.members.push({ ...m, id: uid() });
  expect(e.kind).toBe("fixed");
  expect(Object.keys(e.shares)).toHaveLength(3);
});
test("historical shares survive member departure", () => {
  const { t, e } = fixture();
  const old = { ...e.shares };
  t.members[1].left = e.at;
  expect(t.expenses[0].shares).toEqual(old);
});
test("editing replaces one expense", () => {
  const { t, e } = fixture();
  saveExpense(
    t,
    { ...e, amount: 999, payments: [{ memberId: t.admin, amountMinor: 999 }] },
    t.admin,
  );
  expect(t.expenses).toHaveLength(3);
  expect(Object.values(t.expenses.at(-1)!.shares)).toEqual([333, 333, 333]);
});
test("deletion enforces authorship and removes allocation", () => {
  const { t, e } = fixture();
  expect(() => deleteExpense(t, e.id, t.members[1].id)).toThrow();
  deleteExpense(t, e.id, t.admin);
  expect(t.expenses).toHaveLength(2);
});
test("circular debt cancels", () => {
  const { t, e } = fixture();
  t.expenses = [];
  for (let i = 0; i < 3; i++)
    saveExpense(
      t,
      {
        ...e,
        id: uid(),
        amount: 500,
        payments: [{ memberId: t.members[i].id, amountMinor: 500 }],
        participants: [t.members[(i + 1) % 3].id],
      },
      t.admin,
    );
  expect(settlement(balances(t)).plan).toEqual([]);
});
const plan = (v: number[]) =>
  settlement(v.map((outstanding, i) => ({ id: String(i), outstanding })));
test("multiple creditors and debtors", () => {
  const v = [-70, -30, 40, 60];
  for (const p of plan(v).plan) {
    v[+p.from] += p.amount;
    v[+p.to] -= p.amount;
  }
  expect(v).toEqual([0, 0, 0, 0]);
});
test("zero balances omitted", () => expect(plan([0, 0]).plan).toEqual([]));
test("exact solution improves on largest-first pairing", () => {
  const p = plan([-8, -7, -5, 10, 8, 2]);
  expect(p.exact).toBe(true);
  expect(p.plan).toHaveLength(4);
});
test("large group uses greedy", () =>
  expect(plan([-9, ...Array(9).fill(1)]).exact).toBe(false));
test("confirmed payments update outstanding only", () => {
  const { t } = fixture(),
    rows = balances(t);
  for (const p of settlement(rows).plan) confirmPayment(t, p, t.admin);
  expect(balances(t).every((r) => !r.outstanding)).toBe(true);
  expect(balances(t).map((r) => r.net)).toEqual(rows.map((r) => r.net));
});
test("duplicate confirmation rejected", () => {
  const { t } = fixture(),
    p = settlement(balances(t)).plan[0];
  confirmPayment(t, p, t.admin);
  expect(() => confirmPayment(t, p, t.admin)).toThrow();
});
test("inserting Ajmer reconciles only adjacent legs", () => {
  const { t } = fixture(),
    original = t.legs;
  t.stops.splice(2, 0, blankStop("Ajmer"));
  reconcile(t);
  expect(t.legs.map((l) => l.mode)).toEqual([
    "Train",
    "Unconfigured",
    "Unconfigured",
    "Bus",
  ]);
  expect(t.legs[3].id).toBe(original[2].id);
});
test("removal removes stale connections", () => {
  const { t } = fixture(),
    s = t.stops.splice(1, 1)[0];
  reconcile(t);
  expect(t.legs).toHaveLength(2);
  expect(t.legs.every((l) => l.from !== s.id && l.to !== s.id)).toBe(true);
});
test("reordering leaves new legs unconfigured", () => {
  const { t } = fixture();
  t.stops.splice(1, 0, t.stops.splice(2, 1)[0]);
  reconcile(t);
  expect(t.legs.every((l) => l.mode === "Unconfigured")).toBe(true);
});
test("unchanged pairs preserve modes and IDs", () => {
  const { t } = fixture(),
    old = structuredClone(t.legs);
  reconcile(t);
  expect(t.legs).toEqual(old);
});
function repository() {
  const m = new Map<string, string>();
  return new LocalRepository(
    () =>
      ({
        clear: () => m.clear(),
        removeItem: (k: string) => m.delete(k),
        get length() {
          return m.size;
        },
        key: (i: number) => [...m.keys()][i],
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => m.set(k, v),
      }) as Storage,
  );
}
test("independent trips", async () => {
  const r = repository(),
    a = await r.create(demo()),
    b = await r.create(demo());
  await r.update(a, a.admin, "Rename", (d) => {
    d.name = "Different";
  });
  expect((await r.list()).trips.find((t) => t.id === b.id)?.name).toBe(
    "Rajasthan Trip",
  );
});
test("obsolete revision rejected", async () => {
  const r = repository(),
    t = await r.create(demo());
  await r.update(t, t.admin, "Rename", (d) => {
    d.name = "Updated";
  });
  await expect(r.update(t, t.admin, "Stale", () => {})).rejects.toThrow(
    /another tab/,
  );
});
test("closed trip rejects expense changes but accepts payments", () => {
  const { t, e } = fixture();
  t.status = "completed";
  expect(() => saveExpense(t, e, t.admin)).toThrow();
  confirmPayment(t, settlement(balances(t)).plan[0], t.admin);
  expect(() => authorize(t, t.members[1].id, true, true)).toThrow();
});
test("Rajasthan scenario and accounting invariants", () => {
  const { t } = fixture(),
    r = balances(t);
  expect(t.expenses.reduce((s, e) => s + e.amount, 0)).toBe(1260000);
  expect(r.map((x) => x.used)).toEqual([410000, 410000, 410000, 30000]);
  expect(r.map((x) => x.net)).toEqual([490000, -170000, -290000, -30000]);
  expect(r.reduce((s, x) => s + x.net, 0)).toBe(0);
  for (const e of t.expenses)
    expect(Object.values(e.shares).reduce((a, b) => a + b, 0)).toBe(e.amount);
  const p = settlement(r).plan;
  expect(p.every((x) => x.to === t.admin)).toBe(true);
  expect(p.reduce((a, b) => a + b.amount, 0)).toBe(490000);
  for (const x of p) confirmPayment(t, x, t.admin);
  expect(balances(t).every((r) => r.outstanding === 0)).toBe(true);
});
