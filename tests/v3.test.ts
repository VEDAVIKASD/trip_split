import { test, expect } from "vitest";
import {
  officialDemo,
  balances,
  confirmPayment,
  authorize,
  reversePayment,
} from "../lib/domain";
import { explain, snapshot } from "../lib/statement";
test("every personal statement line reconciles to member net", () => {
  const t = officialDemo();
  for (const m of balances(t))
    expect(t.expenses.reduce((n, e) => n + explain(t, e, m.id).net, 0)).toBe(
      m.net,
    );
  expect(explain(t, t.expenses[0], t.members[3].id).reason).toMatch(
    /before joining/,
  );
});
test("partial payment reduces outstanding by amount paid and preserves spending", () => {
  const t = officialDemo(),
    old = snapshot(t),
    p = old.plan[0];
  confirmPayment(t, p, t.admin, 123);
  const after = snapshot(t);
  expect(after.spent).toBe(old.spent);
  expect(after.rows.find((r) => r.id === p.from)!.outstanding).toBe(
    old.rows.find((r) => r.id === p.from)!.outstanding + 123,
  );
  expect(() => confirmPayment(t, p, t.admin)).toThrow();
  reversePayment(t, t.payments[0].id, t.admin);
  expect(snapshot(t)).toEqual(old);
});
test.each([0, -1, Infinity, 0.1, 99999999])(
  "reject invalid partial %s",
  (v) => {
    const t = officialDemo();
    expect(() => confirmPayment(t, snapshot(t).plan[0], t.admin, v)).toThrow();
  },
);
test("future departure retains current editing permissions", () => {
  const t = officialDemo();
  t.members[1].left = "2099-01-01T00:00:00.000Z";
  expect(authorize(t, t.members[1].id).name).toBe("Riya");
});
