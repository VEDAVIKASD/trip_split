import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Legend,
} from "recharts";
import { Trip, balances, cats, money, decimal } from "../lib/domain";
import { analytics } from "../lib/analytics";
export default function Analytics({ t }: { t: Trip }) {
  const {
      total,
      rows,
      categories,
      daily,
      personal,
      destinations,
      dailyAverage,
      memberAverage,
    } = analytics(t),
    cash = (n: number) => money(n, t.currency),
    major = (n: number) => Number(decimal(n, t.currency));
  return (
    <>
      <h2>Financial analytics</h2>
      <div className="metrics">
        {[
          ["Total expenditure", cash(total)],
          [
            "Average per historical member (" + rows.length + ")",
            cash(memberAverage),
          ],
          ["Daily average", cash(dailyAverage)],
          ["Expenses", t.expenses.length],
          [
            "Outstanding",
            cash(rows.reduce((s, r) => s + Math.max(0, r.outstanding), 0)),
          ],
          [
            "Highest category",
            [...categories].sort((a, b) => b.value - a.value)[0]?.name ?? "—",
          ],
          [
            "Budget remaining",
            t.budget !== null ? cash(t.budget - total) : "Unset",
          ],
          [
            "Budget used",
            t.budget ? Math.round((total / t.budget) * 100) + "%" : "—",
          ],
        ].map(([k, v]) => (
          <article key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </article>
        ))}
      </div>
      {t.budget && total >= t.budget * 0.9 ? (
        <p role="status">
          {total > t.budget
            ? "Budget exceeded"
            : "At least 90% of the trip budget has been used"}
          .
        </p>
      ) : null}
      {t.budget !== null && (
        <article>
          <h3>Budget versus actual</h3>
          <progress
            aria-label="Budget used"
            value={total}
            max={t.budget || 1}
          />{" "}
          <b>
            {cash(total)} / {cash(t.budget)}
          </b>
        </article>
      )}
      <article>
        <h3>Settlement progress</h3>
        {(() => {
          const sent = t.payments
              .filter((p) => p.status === "paid")
              .reduce((s, p) => s + p.amount, 0),
            left = rows.reduce((s, r) => s + Math.max(0, r.outstanding), 0);
          return (
            <>
              <progress
                aria-label="Settlement progress"
                value={sent}
                max={sent + left || 1}
              />
              <p>
                {cash(sent)} confirmed · {cash(left)} remaining
              </p>
            </>
          );
        })()}
      </article>
      {!total ? (
        <p>Add an expense to see spending charts.</p>
      ) : (
        <div className="charts">
          <article>
            <h3>Spending by category · {t.currency}</h3>
            <ResponsiveContainer width="100%" height={230}>
              <PieChart>
                <Pie
                  data={categories}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={72}
                />
                <Legend />
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </article>
          <article>
            <h3>Daily spending · {t.currency}</h3>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={daily}>
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <CartesianGrid vertical={false} />
                <Bar dataKey="Spent" fill="#548263" />
              </BarChart>
            </ResponsiveContainer>
          </article>
          <article>
            <h3>Paid versus consumed · {t.currency}</h3>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart
                data={rows.map((r) => ({
                  name: r.name,
                  Paid: major(r.paid),
                  Consumed: major(r.used),
                }))}
              >
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="Paid" fill="#245741" />
                <Bar dataKey="Consumed" fill="#bb915b" />
              </BarChart>
            </ResponsiveContainer>
          </article>
        </div>
      )}
      <h3>Personal spending</h3>
      {rows.map((r) => (
        <article key={r.id}>
          <b>{r.name}</b>
          <p>
            Paid {cash(r.paid)} · Consumed {cash(r.used)} · Net {cash(r.net)} ·{" "}
            {r.outstanding ? "Outstanding " + cash(r.outstanding) : "Settled"}
          </p>
          <small>
            {personal[r.id]
              .map((c) => c.name + " " + cash(c.value))
              .join(" · ") || "No allocated spending"}
          </small>
        </article>
      ))}
      <h3>By destination</h3>
      {destinations.map((s) => (
        <div className="row" key={s.id}>
          {s.name}
          <b>{cash(s.value)}</b>
        </div>
      ))}
    </>
  );
}
