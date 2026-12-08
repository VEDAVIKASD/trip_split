import { Trip, balances, cats, decimal } from "./domain";
export function analytics(t: Trip) {
  const total = t.expenses.reduce((s, e) => s + e.amount, 0),
    rows = balances(t);
  const major = (n: number) => Number(decimal(n, t.currency));
  const categories = cats
    .map((name, i) => ({
      name,
      value: major(
        t.expenses
          .filter((e) => e.category === name)
          .reduce((s, e) => s + e.amount, 0),
      ),
      fill: ["#245741", "#65876b", "#b67c45", "#758eab", "#a5768b", "#9b985e"][
        i
      ],
    }))
    .filter((c) => c.value);
  const days = new Map<string, number>(),
    format = new Intl.DateTimeFormat("en-CA", { timeZone: t.zone });
  for (const e of t.expenses) {
    const day = format.format(new Date(e.at));
    days.set(day, (days.get(day) ?? 0) + e.amount);
  }
  const length = 1 + (Date.parse(t.end) - Date.parse(t.start)) / 86400000;
  // Keep exceptionally long trips responsive by displaying only days with expenses.
  if (length <= 3660)
    for (let i = 0; i < length; i++) {
      const day = new Date(Date.parse(t.start) + i * 86400000)
        .toISOString()
        .slice(0, 10);
      if (!days.has(day)) days.set(day, 0);
    }
  const daily = [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, v]) => ({ name, Spent: major(v) }));
  const personal = Object.fromEntries(
    rows.map((m) => [
      m.id,
      cats
        .map((name) => ({
          name,
          value: t.expenses
            .filter((e) => e.category === name)
            .reduce((s, e) => s + (e.shares[m.id] ?? 0), 0),
        }))
        .filter((c) => c.value),
    ]),
  );
  const destinations = [...t.stops, { id: "", name: "Trip-wide" }].map((s) => ({
    id: s.id,
    name: s.name,
    value: t.expenses
      .filter((e) => e.stop === s.id)
      .reduce((sum, e) => sum + e.amount, 0),
  }));
  return {
    total,
    rows,
    categories,
    daily,
    personal,
    destinations,
    dailyAverage: Math.round(total / length),
    memberAverage: Math.round(total / rows.length),
  };
}
