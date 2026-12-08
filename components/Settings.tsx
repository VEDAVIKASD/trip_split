import {
  balances,
  check,
  decimal,
  money,
  settlement,
  units,
  type Trip,
} from "../lib/domain";
import { validate } from "../lib/repository";
import {
  applyPlace,
  csv,
  download,
  Form,
  stopPlace,
  type Field,
} from "./common";
import type { EditTrip, OpenDialog } from "./workspaceActions";

type SettingsProps = {
  t: Trip;
  admin: boolean;
  locked: boolean;
  basics: Field[];
  edit: EditTrip;
  open: OpenDialog;
};

export default function Settings({
  t,
  admin,
  locked,
  basics,
  edit,
  open,
}: SettingsProps) {
  const sorted = [...t.expenses].sort((a, b) => b.at.localeCompare(a.at));
  const rows = balances(t);
  const plan = settlement(rows);
  const total = t.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const who = (id: string) =>
    t.members.find((m) => m.id === id)?.name ?? "Unknown";
  const cash = (amount: number) => money(amount, t.currency);
  return (
    <>
      <h2>Trip settings</h2>
      {admin && !locked && (
        <Form
          key={t.revision}
          fields={basics.map((f) => ({
            place:
              f.key === "origin"
                ? stopPlace(t.stops[0])
                : f.key === "destination"
                  ? stopPlace(t.stops.at(-1)!)
                  : undefined,
            ...f,
            value:
              f.key === "budget"
                ? t.budget === null
                  ? ""
                  : decimal(t.budget, t.currency)
                : String(t[f.key as keyof Trip] ?? ""),
          }))}
          onSave={(v) =>
            edit(
              "Updated trip settings",
              (d) => {
                check(
                  v.currency === d.currency ||
                    (!d.expenses.length &&
                      !d.payments.length &&
                      !d.activity.some((a) => a.action.includes("expense"))),
                  "Currency is locked after recording expenses",
                );
                d.name = v.name;
                applyPlace(d.stops[0], v.origin, v.originPlace);
                d.origin = d.stops[0].name;
                applyPlace(d.stops.at(-1)!, v.destination, v.destinationPlace);
                d.destination = d.stops.at(-1)!.name;
                d.currency = v.currency as Trip["currency"];
                d.start = v.start;
                d.end = v.end;
                d.budget = v.budget ? units(v.budget, d.currency) : null;
                d.description = v.description;
                d.zone = v.zone;
              },
              true,
            )
          }
        />
      )}
      <h3>Trip lifecycle</h3>
      <p>Status · {t.status}</p>
      {admin && (
        <div className="actions">
          {t.status === "planning" && (
            <button
              onClick={() =>
                edit(
                  "Started trip",
                  (d) => {
                    d.status = "ongoing";
                  },
                  true,
                )
              }
            >
              Start trip
            </button>
          )}
          {t.status === "ongoing" && (
            <button
              onClick={() =>
                open(
                  "Close trip?",
                  <>
                    <p>
                      {cash(total)} spent · {t.expenses.length} expenses ·{" "}
                      {plan.plan.length} pending payments.
                    </p>
                    {plan.plan.map((p) => (
                      <p key={p.from + p.to}>
                        {who(p.from)} → {who(p.to)} · {cash(p.amount)}
                      </p>
                    ))}
                    <button
                      onClick={() =>
                        edit(
                          "Closed trip",
                          (d) => {
                            validate(d);
                            check(
                              !d.review.length,
                              "Review flagged expenses before closure",
                            );
                            d.status = "completed";
                          },
                          true,
                        )
                      }
                    >
                      Confirm closure
                    </button>
                  </>,
                )
              }
            >
              Close trip
            </button>
          )}
          {t.status === "completed" && (
            <button
              onClick={() =>
                edit(
                  "Reopened trip",
                  (d) => {
                    d.status = "ongoing";
                  },
                  true,
                  true,
                )
              }
            >
              Reopen trip
            </button>
          )}
        </div>
      )}
      <h3>Export trip data</h3>
      <div className="actions">
        {Object.entries({
          Expenses: [
            [
              "Title",
              "Date",
              "Category",
              "Payer",
              "Amount (" + t.currency + ")",
            ],
            ...sorted.map((e) => [
              e.title,
              e.at,
              e.category,
              e.payments
                .map((p) => who(p.memberId) + " " + cash(p.amountMinor))
                .join(", "),
              decimal(e.amount, t.currency),
            ]),
          ],
          Contributions: [
            ["Expense ID", "Title", "Contributor", t.currency],
            ...sorted.flatMap((e) =>
              e.payments.map((p) => [
                e.id,
                e.title,
                who(p.memberId),
                decimal(p.amountMinor, t.currency),
              ]),
            ),
          ],
          Shares: [
            ["Expense ID", "Title", "Participant", t.currency],
            ...sorted.flatMap((e) =>
              Object.entries(e.shares).map(([id, n]) => [
                e.id,
                e.title,
                who(id),
                decimal(n, t.currency),
              ]),
            ),
          ],
          Balances: [
            ["Member", "Paid", "Consumed", "Net", "Outstanding"],
            ...rows.map((r) => [
              r.name,
              ...[r.paid, r.used, r.net, r.outstanding].map((v) =>
                decimal(v, t.currency),
              ),
            ]),
          ],
          Settlement: [
            ["Sender", "Recipient", "Amount (" + t.currency + ")"],
            ...plan.plan.map((p) => [
              who(p.from),
              who(p.to),
              decimal(p.amount, t.currency),
            ]),
          ],
        }).map(([k, v]) => (
          <button
            key={k}
            onClick={() => download(k + ".csv", csv(v), "text/csv")}
          >
            {k} CSV
          </button>
        ))}
        <button
          onClick={() =>
            download(
              "trip.json",
              JSON.stringify(t, null, 2),
              "application/json",
            )
          }
        >
          Trip JSON
        </button>
      </div>
    </>
  );
}
