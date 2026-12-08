import {
  Trip,
  demo,
  officialDemo,
  saveExpense,
  uid,
  reconcile,
  now,
} from "./domain";
export function startWalk() {
  const t = demo();
  t.name = "Rajasthan walkthrough";
  t.demo = false;
  t.walkStep = 0;
  t.members.pop();
  t.users.pop();
  t.expenses = [];
  return t;
}
export function addSharedBill(t: Trip, actor: string) {
  const [a, b] = t.members;
  saveExpense(
    t,
    {
      id: uid(),
      title: "Shared group dinner",
      amount: 100000,
      payments: [
        { memberId: a.id, amountMinor: 70000 },
        { memberId: b.id, amountMinor: 30000 },
      ],
      split: "equal",
      kind: "regular",
      at: "2026-12-04T14:00:00.000Z",
      participants: t.members.map((m) => m.id),
      shares: {},
      actor,
      created: now(),
      updated: now(),
      stop: "",
      notes: "",
      override: "",
      exceptions: [],
      category: "Food",
    },
    actor,
  );
}
export const walkLabels = [
  "Insert Ajmer between Jaipur and Pushkar",
  "Record the hotel booking and Day 2 dinner",
  "Add Neha on Day 4",
  "Record the scooter rental",
  "Add the ₹700 / ₹300 shared dinner",
  "Inspect live balances",
  "Review closure and settlement",
];
export function walkAction(t: Trip, actor: string) {
  const n = t.walkStep ?? 0,
    seed = officialDemo();
  if (n === 0) {
    t.stops.splice(2, 0, seed.stops[2]);
    reconcile(t);
    t.legs[1].mode = t.legs[2].mode = "Car or cab";
  }
  if (n === 1 || n === 3) {
    for (const e of n === 1
      ? seed.expenses.slice(0, 2)
      : seed.expenses.slice(2)) {
      const match = (id: string) =>
        t.members.find(
          (m) => m.name === seed.members.find((x) => x.id === id)!.name,
        )!.id;
      saveExpense(
        t,
        {
          ...e,
          actor,
          stop:
            t.stops.find(
              (s) => s.name === seed.stops.find((x) => x.id === e.stop)?.name,
            )?.id ?? "",
          participants: e.participants.map(match),
          payments: e.payments.map((p) => ({
            ...p,
            memberId: match(p.memberId),
          })),
        },
        actor,
      );
    }
  }
  if (n === 2) {
    t.members.push(seed.members[3]);
    t.users.push(seed.users[3]);
  }
  if (n === 4) addSharedBill(t, actor);
  t.walkStep = n + 1;
}
