import { Trip, allocate, money, units, decimal } from "../lib/domain";
export type Row = { id: string; value: string };
export function parseValue(v: string, c: string) {
  try {
    return units(v, c, true);
  } catch {
    return NaN;
  }
}
export default function Contributors({
  t,
  amount,
  multi,
  setMulti,
  rows,
  change,
}: {
  t: Trip;
  amount: string;
  multi: boolean;
  setMulti: (v: boolean) => void;
  rows: Row[];
  change: (v: Row[]) => void;
}) {
  const n = parseValue(amount, t.currency),
    sum = rows.reduce((s, r) => s + parseValue(r.value || "0", t.currency), 0),
    remaining = n - sum,
    unused = t.members.filter((m) => !rows.some((r) => r.id === m.id));
  function patch(i: number, delta: Partial<Row>) {
    change(rows.map((r, j) => (i === j ? { ...r, ...delta } : r)));
  }
  return (
    <fieldset>
      <legend>Paid by</legend>
      <div className="seg">
        {[false, true].map((m) => (
          <button
            aria-pressed={m === multi}
            type="button"
            key={String(m)}
            onClick={() => {
              if (m && !multi && rows.length === 1 && unused.length)
                change([
                  { ...rows[0], value: rows[0].value || amount },
                  { id: unused[0].id, value: "" },
                ]);
              setMulti(m);
            }}
          >
            {m ? "Multiple people" : "One person"}
          </button>
        ))}
      </div>
      {(multi ? rows : rows.slice(0, 1)).map((r, i) => (
        <div className="fundrow" key={i}>
          <span className="avatar">
            {t.members.find((m) => m.id === r.id)?.name.slice(0, 1)}
          </span>
          <select
            aria-label={"Payer " + (i + 1)}
            value={r.id}
            onChange={(e) => patch(i, { id: e.target.value })}
          >
            {t.members
              .filter(
                (m) =>
                  !multi || m.id === r.id || unused.some((v) => v.id === m.id),
              )
              .map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
          {multi ? (
            <>
              <input
                aria-label={"Contribution " + (i + 1)}
                inputMode="decimal"
                value={r.value}
                onChange={(e) => patch(i, { value: e.target.value })}
              />
              <small>
                {n && Number.isFinite(parseValue(r.value, t.currency))
                  ? Math.round((100 * parseValue(r.value, t.currency)) / n)
                  : 0}
                %
              </small>
              <button
                type="button"
                disabled={rows.length === 1}
                aria-label={"Remove payer " + (i + 1)}
                onClick={() => change(rows.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </>
          ) : (
            <b>{Number.isFinite(n) ? money(n, t.currency) : "—"}</b>
          )}
        </div>
      ))}
      {multi && (
        <>
          <div className="actions">
            <button
              type="button"
              disabled={!unused.length}
              onClick={() => change([...rows, { id: unused[0].id, value: "" }])}
            >
              Add another payer
            </button>
            <button
              type="button"
              disabled={!(n > 0)}
              onClick={() => {
                const parts = allocate(
                  n,
                  rows.map((r) => r.id),
                );
                change(
                  rows.map((r) => ({
                    ...r,
                    value: decimal(parts[r.id], t.currency),
                  })),
                );
              }}
            >
              Split payment equally
            </button>
            <button
              type="button"
              disabled={!(remaining > 0)}
              onClick={() => {
                const i = rows.findIndex((r) => !r.value) || 0,
                  j = i < 0 ? rows.length - 1 : i;
                patch(j, {
                  value: decimal(
                    parseValue(rows[j].value || "0", t.currency) + remaining,
                    t.currency,
                  ),
                });
              }}
            >
              Allocate remaining
            </button>
          </div>
          {Number.isFinite(remaining) && (
            <p role="status">
              {money(sum, t.currency)} contributed ·{" "}
              {money(Math.abs(remaining), t.currency)}{" "}
              {remaining < 0 ? "over total" : "remaining to allocate"}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
