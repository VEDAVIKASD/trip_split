import Contributors, { Row, parseValue } from "./Contributors";
import { contributed, validateContributions } from "../lib/contributions";
import { useState } from "react";
import {
  Trip,
  Expense,
  allocate,
  cats,
  decimal,
  units,
  eligible,
  uid,
  now,
  money,
  balances,
} from "../lib/domain";
import { zonedLocal, zonedIso } from "./common";
export default function ExpenseForm({
  t,
  actor,
  e,
  save,
  initial,
  simulatedAt,
}: {
  t: Trip;
  actor: string;
  simulatedAt?: string;
  e?: Expense;
  initial?: { stop: string; title: string };
  save: (e: Expense, confirm: boolean) => void;
}) {
  const iso = (v: string) => zonedIso(v, t.zone),
    local = (v: string) => zonedLocal(v, t.zone);
  const [at, date] = useState(local(e?.at ?? simulatedAt ?? now())),
    [amount, setAmount] = useState(e ? decimal(e.amount, t.currency) : ""),
    [ids, select] = useState(
      e?.participants ??
        t.members.filter((m) => eligible(m, iso(at))).map((m) => m.id),
    ),
    [split, mode] = useState(e?.split ?? "equal"),
    [exact, setExact] = useState<Record<string, string>>(
      Object.fromEntries(
        Object.entries(e?.shares ?? {}).map(([k, v]) => [
          k,
          decimal(v, t.currency),
        ]),
      ),
    ),
    [warning, warn] = useState("");
  const [multi, setMulti] = useState((e?.payments.length ?? 0) > 1),
    [funders, change] = useState<Row[]>(
      e?.payments.map((p) => ({
        id: p.memberId,
        value: decimal(p.amountMinor, t.currency),
      })) ?? [{ id: actor, value: "" }],
    );
  const payments = (multi ? funders : funders.slice(0, 1)).map((r) => ({
    memberId: r.id,
    amountMinor: parseValue(multi ? r.value : amount, t.currency),
  }));
  const admin = t.members.find((m) => m.id === actor)?.role === "admin",
    eligibleIds = t.members
      .filter((m) => at && eligible(m, iso(at)))
      .map((m) => m.id),
    outside = ids.some((id) => !eligibleIds.includes(id));
  let shares: Record<string, number> = {},
    message = "";
  try {
    validateContributions(
      payments,
      units(amount, t.currency),
      t.members.map((m) => m.id),
    );
    shares = allocate(
      units(amount, t.currency),
      ids,
      split === "exact"
        ? Object.fromEntries(
            ids.map((id) => [id, units(exact[id] || "0", t.currency, true)]),
          )
        : undefined,
    );
  } catch (err) {
    message = (err as Error).message;
  }
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const f = new FormData(ev.currentTarget),
          v = (k: string) => String(f.get(k) ?? "");
        save(
          {
            id: e?.id ?? uid(),
            title: v("title").trim(),
            amount: units(amount, t.currency),
            at: iso(at),
            payments,
            participants: ids,
            shares,
            category: v("category") as Expense["category"],
            split,
            kind: v("kind") as Expense["kind"],
            notes: v("notes"),
            stop: v("stop"),
            override: v("reason"),
            exceptions: [],
            actor,
            created: e?.created ?? now(),
            updated: now(),
          },
          f.has("confirm"),
        );
      }}
    >
      <div className="fields">
        <label>
          Expense title
          <input
            name="title"
            required
            defaultValue={e?.title ?? initial?.title}
          />
        </label>
        <label>
          Amount ({t.currency})
          <input
            inputMode="decimal"
            required
            value={amount}
            onChange={(x) => setAmount(x.target.value)}
          />
        </label>
        <label>
          Date and time · {t.zone}
          <input
            type="datetime-local"
            required
            value={at}
            onChange={(x) => {
              const a = x.target.value;
              date(a);
              select(
                t.members
                  .filter((m) => a && eligible(m, iso(a)))
                  .map((m) => m.id),
              );
              warn("Date changed. Review the updated participant selection.");
            }}
          />
        </label>
        <fieldset>
          <legend>Category</legend>
          <div className="category-options">
            {cats.map((c) => (
              <label key={c}>
                <input
                  type="radio"
                  name="category"
                  value={c}
                  defaultChecked={c === (e?.category ?? cats[0])}
                />
                {c}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Cost type
          <select aria-label="Cost type" name="kind" defaultValue={e?.kind}>
            <option>regular</option>
            <option>fixed</option>
          </select>
        </label>
        <label>
          Route stop
          <select
            aria-label="Route stop"
            name="stop"
            defaultValue={e?.stop ?? initial?.stop}
          >
            <option value="">Trip-wide</option>
            {t.stops.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Split
          <select
            aria-label="Split"
            value={split}
            onChange={(x) => mode(x.target.value as Expense["split"])}
          >
            <option>equal</option>
            <option>exact</option>
          </select>
        </label>
      </div>
      <Contributors
        t={t}
        {...{ amount, multi, setMulti, rows: funders, change }}
      />
      <fieldset>
        <legend>Split between</legend>
        <button type="button" onClick={() => select(eligibleIds)}>
          All eligible members
        </button>{" "}
        {admin && (
          <button
            type="button"
            onClick={() => select(t.members.map((m) => m.id))}
          >
            Include all trip members
          </button>
        )}
        {warning && <p role="status">{warning}</p>}
        {t.members.map((m) => (
          <div className="row" key={m.id}>
            <label className="inline">
              <input
                type="checkbox"
                checked={ids.includes(m.id)}
                disabled={!admin && !eligibleIds.includes(m.id)}
                onChange={(x) =>
                  select(
                    x.target.checked
                      ? [...ids, m.id]
                      : ids.filter((id) => id !== m.id),
                  )
                }
              />
              {m.name}
              {!eligibleIds.includes(m.id) && " · outside membership dates"}
            </label>
            {split === "exact" && ids.includes(m.id) ? (
              <input
                className="amount"
                aria-label={"Share for " + m.name}
                inputMode="decimal"
                value={exact[m.id] ?? ""}
                onChange={(x) => setExact({ ...exact, [m.id]: x.target.value })}
              />
            ) : (
              <span>{money(shares[m.id] ?? 0, t.currency)}</span>
            )}
          </div>
        ))}
        {split === "exact" &&
          (() => {
            try {
              return (
                <p>
                  Unallocated{" "}
                  {money(
                    units(amount, t.currency) -
                      ids.reduce(
                        (s, id) =>
                          s + units(exact[id] || "0", t.currency, true),
                        0,
                      ),
                    t.currency,
                  )}
                </p>
              );
            } catch {
              return null;
            }
          })()}
      </fieldset>
      {outside && (
        <>
          <label>
            Override reason
            <input name="reason" required defaultValue={e?.override} />
          </label>
          <label className="inline">
            <input type="checkbox" name="confirm" required />
            Confirm historical eligibility override
          </label>
        </>
      )}
      {amount && !message && (
        <details>
          <summary>Preview balance changes</summary>
          {balances(t).map((m) => {
            const previous =
              contributed(e?.payments ?? [], m.id) - (e?.shares[m.id] ?? 0);
            const next = contributed(payments, m.id) - (shares[m.id] ?? 0);
            return (
              <p key={m.id}>
                {m.name} · {money(m.net, t.currency)} →{" "}
                {money(m.net - previous + next, t.currency)}
              </p>
            );
          })}
        </details>
      )}
      <label>
        Notes
        <textarea name="notes" defaultValue={e?.notes} />
      </label>
      {amount && message && <p role="status">{message}</p>}
      <button
        className="primary"
        disabled={!!message || !at || (outside && !admin)}
      >
        Save expense
      </button>
    </form>
  );
}
