import { validateContributions } from "./contributions";
import { Trip, schema, allocate, check } from "./domain";
export function validate(raw: unknown): Trip {
  const payload = structuredClone(raw) as Record<string, unknown>;
  if (payload.version === 1 && Array.isArray(payload.expenses)) {
    for (const e of payload.expenses) {
      e.payments = [
        {
          memberId: e.payer ?? e.payerId,
          amountMinor: e.amount ?? e.amountMinor,
        },
      ];
      delete e.payer;
      delete e.payerId;
    }
    payload.version = 2;
  }
  const t = schema.parse(payload);
  new Intl.DateTimeFormat("en", { timeZone: t.zone });

  check(t.start <= t.end, "Invalid trip dates");
  const ids = new Set(t.members.map((m) => m.id));
  check(ids.has(t.admin), "Invalid administrator");
  for (const group of [
    t.members,
    t.stops,
    t.legs,
    t.expenses,
    t.payments,
    t.activity,
  ])
    check(
      new Set(group.map((x) => x.id)).size === group.length,
      "Duplicate record ID",
    );
  check(
    t.members.some((m) => m.id === t.admin && m.role === "admin" && !m.left),
    "An active owner is required",
  );
  check(
    t.members.every((m) => !m.left || m.joined <= m.left),
    "Invalid membership dates",
  );
  check(
    t.stops.every(
      (s) =>
        (s.lat === null) === (s.lng === null) &&
        (!s.arrival || !s.departure || s.arrival <= s.departure),
    ),
    "Invalid stop coordinates or dates",
  );
  check(
    t.legs.length === t.stops.length - 1 &&
      t.legs.every(
        (l, i) => l.from === t.stops[i].id && l.to === t.stops[i + 1].id,
      ),
    "Stale route connection",
  );
  check(
    t.payments.every(
      (p) => ids.has(p.from) && ids.has(p.to) && p.from !== p.to,
    ),
    "Invalid settlement parties",
  );
  for (const e of t.expenses) {
    check(
      e.participants.every((x) => ids.has(x)),
      "Unknown expense member",
    );
    validateContributions(e.payments, e.amount, [...ids]);
    check(
      ids.has(e.actor) && (!e.stop || t.stops.some((s) => s.id === e.stop)),
      "Invalid expense author or stop",
    );
    check(
      Object.keys(e.shares).length === e.participants.length,
      "Unexpected share",
    );
    allocate(e.amount, e.participants, e.shares);
    if (e.split === "equal") {
      const shares = allocate(e.amount, e.participants);
      check(
        e.participants.every((id) => shares[id] === e.shares[id]),
        "Invalid equal split",
      );
    }
  }
  check(
    Number.isSafeInteger(t.expenses.reduce((s, e) => s + e.amount, 0)),
    "Trip total exceeds supported precision",
  );
  return t;
}
