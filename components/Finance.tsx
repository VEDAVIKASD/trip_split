import { useState } from "react";
import {
  Trip,
  Expense,
  Member,
  eligible,
  money,
  uid,
  now,
  saveExpense,
  allocate,
  units,
  settlement,
  Transfer,
} from "../lib/domain";
import { explain, snapshot } from "../lib/statement";
import { zonedLocal, zonedIso } from "./common";
import ExpenseForm from "./ExpenseForm";
export function Statement({
  t,
  actor,
  only,
}: {
  t: Trip;
  actor: string;
  only?: Expense;
}) {
  const [id, pick] = useState(actor);
  const member = t.members.find((m) => m.id === id) ?? t.members[0],
    cash = (v: number) => money(v, t.currency),
    r = snapshot(t).rows.find((x) => x.id === member.id)!;
  return (
    <details>
      <summary>
        {only ? "Why am I paying this?" : "Individual financial statement"}
      </summary>
      <label>
        Traveller
        <select
          aria-label="Statement traveller"
          value={member.id}
          onChange={(e) => pick(e.target.value)}
        >
          {t.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        Joined {zonedLocal(member.joined, t.zone)} ·{" "}
        {member.left
          ? "Left " + zonedLocal(member.left, t.zone)
          : "No departure recorded"}{" "}
        · {t.zone}
      </p>
      {(only ? [only] : t.expenses).map((e) => {
        const a = explain(t, e, member.id);
        return (
          <article key={e.id}>
            <b>{e.title}</b>
            <p>
              {a.reason} · {zonedLocal(e.at, t.zone)}
            </p>
            <small>
              {e.payments
                .map(
                  (p) =>
                    t.members.find((m) => m.id === p.memberId)?.name +
                    " contributed " +
                    cash(p.amountMinor),
                )
                .join(" · ")}
            </small>
            <p>
              Paid {cash(a.paid)} − consumed {cash(a.share)} = net {cash(a.net)}
            </p>
            {e.approvedBy && e.exceptions.includes(member.id) && (
              <p>
                Approved by {t.members.find((m) => m.id === e.approvedBy)?.name}
              </p>
            )}
            {t.review.includes(e.id) && (
              <p>Membership changed. Saved allocation awaits review.</p>
            )}
          </article>
        );
      })}
      {!only && (
        <p>
          Original net {cash(r.net)} · Net reimbursements sent{" "}
          {cash(r.outstanding - r.net)} · Outstanding {cash(r.outstanding)}
        </p>
      )}
    </details>
  );
}
export function Timeline({ t }: { t: Trip }) {
  const [chosen, choose] = useState(t.expenses[0]?.id ?? ""),
    [focus, setFocus] = useState(t.members[0].id),
    expense = t.expenses.find((e) => e.id === chosen),
    m = t.members.find((x) => x.id === focus) ?? t.members[0];
  const start = Date.parse(zonedIso(t.start + "T00:00", t.zone)),
    end = Date.parse(zonedIso(t.end + "T23:59", t.zone)),
    pos = (at: string) =>
      Math.max(
        0,
        Math.min(
          100,
          (100 * (Date.parse(at) - start)) / Math.max(1, end - start),
        ),
      );
  return (
    <section>
      <h3>Participation timeline</h3>
      <div className="axis">
        <span>{t.start}</span>
        <span>{t.end}</span>
      </div>
      {t.members.map((x) => (
        <div className="timeRow" key={x.id}>
          <button onClick={() => setFocus(x.id)}>{x.name}</button>
          <div
            className="timeTrack"
            style={{
              minHeight:
                32 +
                t.expenses.filter((e) => e.participants.includes(x.id)).length *
                  26,
            }}
          >
            <span
              className={
                "timeBar " + (expense && eligible(x, expense.at) ? "in" : "")
              }
              style={{
                left: pos(x.joined) + "%",
                width:
                  Math.max(0.4, (x.left ? pos(x.left) : 100) - pos(x.joined)) +
                  "%",
              }}
              title={"Joined " + x.joined + (x.left ? " · Left " + x.left : "")}
              aria-hidden="true"
            />
            {t.expenses
              .filter((e) => e.participants.includes(x.id))
              .map((e, i) => (
                <button
                  className="eventDot"
                  style={{ left: pos(e.at) + "%", top: 27 + i * 26 }}
                  title={e.title}
                  aria-label={e.title + " · " + x.name}
                  key={e.id}
                  onClick={() => {
                    choose(e.id);
                    setFocus(x.id);
                  }}
                />
              ))}
          </div>
        </div>
      ))}
      <label>
        Inspect expense
        <select value={chosen} onChange={(e) => choose(e.target.value)}>
          {t.expenses.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      </label>
      <p>
        {m.name} · Joined {zonedLocal(m.joined, t.zone)}
        {m.left ? " · Left " + zonedLocal(m.left, t.zone) : ""}
        {expense ? " · " + explain(t, expense, m.id).reason : ""}
      </p>
    </section>
  );
}
export function Flow({ t, plan }: { t: Trip; plan: Transfer[] }) {
  const names = (id: string) => t.members.find((m) => m.id === id)?.name;
  return (
    <div className="flow" aria-label="Debt flow diagram">
      {plan.map((p) => (
        <div key={p.from + p.to}>
          <b>{names(p.from)}</b>
          <span>━━ {money(p.amount, t.currency)} →</span>
          <b>{names(p.to)}</b>
        </div>
      ))}
    </div>
  );
}
export function Simulator({ t, actor }: { t: Trip; actor: string }) {
  const [draft, set] = useState(() => structuredClone(t)),
    [form, show] = useState<string | null>(null),
    [err, error] = useState(""),
    [who, person] = useState(t.members[0].id),
    [adjust, adjustDates] = useState(false);
  const cash = (v: number) => money(v, t.currency),
    a = snapshot(t),
    b = snapshot(draft),
    m = draft.members.find((x) => x.id === who) ?? draft.members[0],
    selected = draft.expenses.find((e) => e.id === form);
  function change(fn: (d: Trip) => void) {
    try {
      const d = structuredClone(draft);
      fn(d);
      set(d);
      error("");
      show(null);
    } catch (e) {
      error((e as Error).message);
    }
  }
  function membership(d: Trip) {
    if (!adjustDates) return;
    for (const e of d.expenses) {
      if (e.kind === "fixed" || e.split === "exact") continue;
      const ids = d.members.filter((m) => eligible(m, e.at)).map((m) => m.id);
      e.shares = allocate(e.amount, ids);
      e.participants = ids;
    }
  }
  return (
    <section>
      <h2>Trip Simulator</h2>
      <p>
        Private scenario. Changes here last until you reset or leave this page.
      </p>
      <div className="actions">
        <button onClick={() => show("new")}>Simulate new expense</button>
        <button
          onClick={() => {
            set(structuredClone(t));
            show(null);
            error("");
          }}
        >
          Reset scenario
        </button>
      </div>
      <label>
        Change a cost or fixed allocation
        <select
          value={selected?.id ?? ""}
          onChange={(e) => show(e.target.value || null)}
        >
          <option value="">Choose expense</option>
          {draft.expenses.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      </label>
      {form && (
        <ExpenseForm
          key={form}
          t={draft}
          actor={draft.admin}
          e={selected}
          save={(e, c) =>
            change((d) => {
              d.status = "ongoing";
              saveExpense(d, e, d.admin, c);
            })
          }
        />
      )}
      <h3>Travellers</h3>
      <label className="inline">
        <input
          type="checkbox"
          checked={adjust}
          onChange={(e) => adjustDates(e.target.checked)}
        />
        Reallocate regular equal expenses among all eligible travellers in this
        scenario
      </label>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const name = String(
            new FormData(ev.currentTarget).get("name"),
          ).trim();
          if (name)
            change((d) => {
              d.members.push({
                id: uid(),
                userId: uid(),
                name,
                role: "member",
                joined: zonedIso(t.start + "T00:00", t.zone),
                left: null,
              });
              membership(d);
            });
        }}
      >
        <label>
          New traveller
          <input name="name" required />
        </label>
        <button>Add simulated traveller</button>
      </form>
      <label>
        Participation dates
        <select value={m.id} onChange={(e) => person(e.target.value)}>
          {draft.members.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <form
        key={m.id + m.joined + m.left}
        onSubmit={(ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          change((d) => {
            const x = d.members.find((x) => x.id === m.id)!;
            x.joined = zonedIso(String(f.get("j")), t.zone);
            x.left = f.get("l") ? zonedIso(String(f.get("l")), t.zone) : null;
            if (x.left && x.left < x.joined)
              throw Error("Departure precedes arrival");
            membership(d);
          });
        }}
      >
        <label>
          Arrival
          <input
            name="j"
            type="datetime-local"
            required
            defaultValue={zonedLocal(m.joined, t.zone)}
          />
        </label>
        <label>
          Departure
          <input
            name="l"
            type="datetime-local"
            defaultValue={zonedLocal(m.left ?? "", t.zone)}
          />
        </label>
        <button>Preview dates</button>
      </form>
      <button
        onClick={() =>
          change((d) => {
            const x = d.members.find((y) => y.id === m.id)!;
            x.left = x.joined;
            membership(d);
          })
        }
      >
        Simulate withdrawal before travel
      </button>
      {err && <p role="alert">{err}</p>}
      <h3>Financial comparison</h3>
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="Financial comparison"
      >
        <table>
          <thead>
            <tr>
              {["Measure", "Current", "Simulated", "Difference"].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ["Trip spending", a.spent, b.spent],
              ...(a.budget !== null
                ? [["Budget remaining", a.budget, b.budget!]]
                : []),
              ...b.rows.flatMap((r) => {
                const old = a.rows.find((x) => x.id === r.id);
                return [
                  [r.name + " · consumed", old?.used ?? 0, r.used],
                  [r.name + " · net", old?.net ?? 0, r.net],
                ];
              }),
            ].map(([label, x, y]) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{cash(+x)}</td>
                <td>{cash(+y)}</td>
                <td>{cash(+y - +x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>
        Transfers · {a.plan.length} → {b.plan.length} (
        {b.plan.length - a.plan.length} difference)
      </h3>
      <b>Current</b>
      <Flow t={t} plan={a.plan} />
      <b>Simulated</b>
      <Flow t={draft} plan={b.plan} />
    </section>
  );
}
