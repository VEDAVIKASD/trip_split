import { check } from "./domain/check";
import { allocate } from "./domain/money";
import { settlement, type Transfer } from "./domain/settlement";
export { check } from "./domain/check";
export { allocate, precision, money, units, decimal } from "./domain/money";
export { settlement, type Transfer } from "./domain/settlement";
import { contributed, validateContributions } from "./contributions";
import { z } from "zod";
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const modes = [
  "Unconfigured",
  "Car or cab",
  "Bus",
  "Train",
  "Flight",
  "Bike or two-wheeler",
  "Walking",
] as const;
export const cats = [
  "Stay",
  "Food",
  "Transport",
  "Activities",
  "Shopping",
  "Other",
] as const;
const id = z.string().uuid(),
  date = z.iso.datetime(),
  name = z.string().trim().min(1),
  minor = z.number().int().nonnegative();
export const userSchema = z.object({
  id,
  displayName: name,
  email: z.email().optional(),
  avatar: z.url().optional(),
  created: date,
});
export type User = z.infer<typeof userSchema>;
const member = z.object({
  id,
  userId: id,
  name,
  joined: date,
  left: date.nullable(),
  periods: z.array(z.object({ joined: date, left: date })).optional(),
  role: z.enum(["admin", "member"]),
});
const stop = z.object({
  id,
  name,
  arrival: z.string(),
  departure: z.string(),
  place: z
    .object({
      name: z.string(),
      address: z.string(),
      lat: z.number(),
      lng: z.number(),
      placeId: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
    })
    .optional(),
  address: z.string(),
  places: z
    .array(z.object({ id, name, category: name, note: z.string() }))
    .optional(),
  notes: z.string(),
  activities: z.string(),
  stay: z.string(),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
});
const leg = z.object({
  id,
  from: id,
  to: id,
  mode: z.enum(modes),
  departure: z.string().optional(),
  arrival: z.string().optional(),
  booking: z.string().optional(),
  estimatedCost: minor.nullable().optional(),
  notes: z.string(),
  km: z.number().nonnegative().nullable(),
  minutes: minor.nullable(),
});
const expense = z.object({
  id,
  title: name,
  amount: minor.positive(),
  category: z.enum(cats),
  at: date,
  payments: z
    .array(z.object({ memberId: id, amountMinor: minor.positive() }))
    .min(1),
  approvedBy: id.optional(),
  participants: z.array(id).min(1),
  shares: z.record(id, minor),
  split: z.enum(["equal", "exact"]),
  kind: z.enum(["regular", "fixed"]),
  stop: z.string(),
  notes: z.string(),
  actor: id,
  created: date,
  updated: date,
  override: z.string(),
  exceptions: z.array(id),
});
const payment = z.object({
  id,
  from: id,
  to: id,
  amount: minor.positive(),
  at: date,
  status: z.enum(["paid", "reversed"]),
  reversedAt: date.optional(),
});
export const schema = z.object({
  version: z.literal(2),
  id,
  name,
  origin: name,
  destination: name,
  description: z.string(),
  start: z.iso.date(),
  end: z.iso.date(),
  zone: name,
  currency: z.enum(["INR", "USD", "EUR", "GBP", "JPY", "KWD"]),
  admin: id,
  invite: id,
  status: z.enum(["planning", "ongoing", "completed"]),
  budget: minor.nullable(),
  created: date,
  updated: date,
  revision: minor,
  users: z.array(userSchema).default([]),
  members: z.array(member),
  stops: z.array(stop).min(2),
  legs: z.array(leg),
  expenses: z.array(expense),
  payments: z.array(payment),
  activity: z.array(z.object({ id, actor: id, action: name, at: date })),
  review: z.array(id),
  demo: z.boolean(),
  walkStep: minor.optional(),
});
export type Trip = z.infer<typeof schema>;
export type Member = z.infer<typeof member>;
export type Stop = z.infer<typeof stop>;
export type Expense = z.infer<typeof expense>;

export const eligible = (m: Member, at: string) =>
  (m.joined <= at && (!m.left || at <= m.left)) ||
  !!m.periods?.some((p) => p.joined <= at && at <= p.left);
export function authorize(
  t: Trip,
  actor: string,
  admin = false,
  closed = false,
) {
  const m = t.members.find((x) => x.id === actor);
  check(
    m && (!m.left || m.left >= now()) && (!admin || m.role === "admin"),
    "An active " + (admin ? "administrator" : "member") + " is required",
  );
  check(closed || t.status !== "completed", "Reopen this trip to make changes");
  return m;
}
export function saveExpense(
  t: Trip,
  e: Expense,
  actor: string,
  confirmed = false,
) {
  const m = authorize(t, actor),
    old = t.expenses.find((x) => x.id === e.id);
  check(
    !old || old.actor === actor || m.role === "admin",
    "Only the author or admin can edit",
  );
  validateContributions(
    e.payments,
    e.amount,
    t.members.map((m) => m.id),
  );
  e.exceptions = e.participants.filter((id) => {
    const p = t.members.find((x) => x.id === id);
    check(p, "Unknown participant");
    return !eligible(p, e.at);
  });
  if (e.exceptions.length)
    check(
      m.role === "admin" && confirmed && e.override.trim(),
      "Confirm the eligibility override and give a reason",
    );
  else e.override = "";
  e.approvedBy = e.exceptions.length ? actor : undefined;
  e.shares = allocate(
    e.amount,
    e.participants,
    e.split === "exact" ? e.shares : undefined,
  );
  e.actor = old?.actor ?? actor;
  e.created = old?.created ?? now();
  e.updated = now();
  expense.parse(e);
  t.expenses = [...t.expenses.filter((x) => x.id !== e.id), e];
  t.review = t.review.filter((id) => id !== e.id);
}
export function deleteExpense(t: Trip, id: string, actor: string) {
  const m = authorize(t, actor),
    e = t.expenses.find((x) => x.id === id);
  check(
    e && (e.actor === actor || m.role === "admin"),
    "Only the author or admin can delete",
  );
  t.expenses = t.expenses.filter((x) => x.id !== id);
  t.review = t.review.filter((x) => x !== id);
}
export function balances(t: Trip) {
  return t.members.map((m) => {
    const paid = t.expenses.reduce(
        (s, e) => s + contributed(e.payments, m.id),
        0,
      ),
      used = t.expenses.reduce((s, e) => s + (e.shares[m.id] ?? 0), 0),
      net = paid - used;
    const outstanding = t.payments
      .filter((p) => p.status === "paid")
      .reduce(
        (s, p) =>
          s + (p.from === m.id ? p.amount : p.to === m.id ? -p.amount : 0),
        net,
      );
    return { ...m, paid, used, net, outstanding };
  });
}
export function confirmPayment(
  t: Trip,
  p: Transfer,
  actor: string,
  amount = p.amount,
) {
  const m = t.members.find((m) => m.id === actor);
  check(m, "Membership required");
  check(
    (m.role === "admin" && (!m.left || m.left >= now())) || actor === p.from,
    "Only the sender or admin can confirm",
  );
  check(
    settlement(balances(t)).plan.some(
      (x) => x.from === p.from && x.to === p.to && x.amount === p.amount,
    ),
    "This proposal is no longer outstanding",
  );
  check(
    Number.isSafeInteger(amount) && amount > 0 && amount <= p.amount,
    "Payment must be positive and within the proposed amount",
  );
  t.payments.push({ ...p, amount, id: uid(), at: now(), status: "paid" });
}
export const blankStop = (name: string): Stop => ({
  id: uid(),
  name,
  arrival: "",
  departure: "",
  notes: "",
  activities: "",
  address: "",
  stay: "",
  lat: null,
  lng: null,
});
export function reconcile(t: Trip) {
  t.legs = t.stops.slice(1).map(
    (s, i) =>
      t.legs.find((l) => l.from === t.stops[i].id && l.to === s.id) ?? {
        id: uid(),
        from: t.stops[i].id,
        to: s.id,
        mode: "Unconfigured",
        km: null,
        minutes: null,
        notes: "",
      },
  );
  t.origin = t.stops[0].name;
  t.destination = t.stops.at(-1)!.name;
}
export function newTrip(
  name: string,
  origin: string,
  destination: string,
  start: string,
  end: string,
  owner: string,
): Trip {
  check(end >= start, "End date precedes start");
  const m: Member = {
    id: uid(),
    userId: uid(),
    name: owner,
    role: "admin",
    joined: now(),
    left: null,
  };
  const t: Trip = {
    id: uid(),
    version: 2,
    name,
    origin,
    destination,
    start,
    end,
    description: "",
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    currency: "INR",
    admin: m.id,
    invite: uid(),
    status: "planning",
    budget: null,
    created: now(),
    updated: now(),
    revision: 0,
    users: [{ id: m.userId, displayName: m.name, created: now() }],
    members: [m],
    stops: [blankStop(origin), blankStop(destination)],
    legs: [],
    expenses: [],
    payments: [],
    review: [],
    activity: [],
    demo: false,
  };
  reconcile(t);
  return schema.parse(t);
}
export function demo() {
  const t = newTrip(
    "Rajasthan Trip",
    "Delhi",
    "Udaipur",
    "2026-12-01",
    "2026-12-06",
    "Aman",
  );
  t.demo = true;
  t.status = "ongoing";
  t.zone = "Asia/Kolkata";
  t.budget = 2000000;
  t.members = ["Aman", "Riya", "Karan", "Neha"].map((name, i) => ({
    ...t.members[0],
    name,
    id: i ? uid() : t.admin,
    userId: uid(),
    joined: "2026-12-0" + (i === 3 ? 4 : 1) + "T00:00:00.000Z",
    role: i ? "member" : "admin",
  }));
  t.users = t.members.map((m) => ({
    id: m.userId,
    displayName: m.name,
    created: m.joined,
  }));
  t.stops = ["Delhi", "Jaipur", "Pushkar", "Udaipur"].map((name, i) => ({
    ...blankStop(name),
    lat: [28.61, 26.91, 26.49, 24.58][i],
    lng: [77.21, 75.79, 74.55, 73.68][i],
    arrival: "2026-12-0" + [1, 2, 4, 6][i] + "T09:00",
  }));
  reconcile(t);
  t.legs.forEach(
    (l, i) => (l.mode = (["Train", "Car or cab", "Bus"] as const)[i]),
  );
  ["Hotel booking", "Dinner", "Scooter rental"].forEach((title, i) => {
    const at = "2026-12-0" + [1, 2, 4][i] + "T12:00:00.000Z";
    saveExpense(
      t,
      {
        id: uid(),
        title,
        amount: [900000, 240000, 120000][i],
        category: cats[[0, 1, 2][i]],
        at,
        payments: [
          {
            memberId: t.members[i].id,
            amountMinor: [900000, 240000, 120000][i],
          },
        ],
        participants: t.members.filter((m) => eligible(m, at)).map((m) => m.id),
        shares: {},
        actor: t.admin,
        created: now(),
        updated: now(),
        override: "",
        exceptions: [],
        kind: i ? "regular" : "fixed",
        split: "equal",
        stop: t.stops[i + 1].id,
        notes: "",
      },
      t.admin,
    );
  });
  return t;
}

export function reversePayment(t: Trip, id: string, actor: string) {
  const m = authorize(t, actor, false, true),
    p = t.payments.find((x) => x.id === id);
  check(
    p && p.status === "paid" && (m.role === "admin" || actor === p.from),
    "This payment cannot be reversed",
  );
  p.status = "reversed";
  p.reversedAt = now();
}
export function officialDemo() {
  const t = demo();
  const ajmer = {
    ...blankStop("Ajmer"),
    lat: 26.45,
    lng: 74.64,
    arrival: "2026-12-03T09:00",
  };
  t.stops.splice(2, 0, ajmer);
  reconcile(t);
  t.legs[1].mode = t.legs[2].mode = "Car or cab";
  return t;
}
