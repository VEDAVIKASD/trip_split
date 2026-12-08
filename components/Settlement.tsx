import {
  balances,
  confirmPayment,
  decimal,
  money,
  now,
  reversePayment,
  settlement,
  units,
  type Trip,
} from "../lib/domain";
import { Form, csv, download } from "./common";
import { Flow, Statement } from "./Finance";
import { usePaymentHandles } from "./PaymentHandles";
import type { EditTrip, OpenDialog } from "./workspaceActions";

type SettlementProps = {
  t: Trip;
  actor: string;
  admin: boolean;
  edit: EditTrip;
  open: OpenDialog;
  run: (action: () => Promise<void>) => Promise<void>;
  tell: (message: string) => void;
};

export default function Settlement({
  t,
  actor,
  admin,
  edit,
  open,
  run,
  tell,
}: SettlementProps) {
  const rows = balances(t);
  const plan = settlement(rows);
  const member = t.members.find((m) => m.id === actor);
  const upi = usePaymentHandles(t.id, t.currency === "INR");
  const who = (id: string) =>
    t.members.find((m) => m.id === id)?.name ?? "Unknown";
  const cash = (amount: number) => money(amount, t.currency);
  const summary =
    t.name +
    " · " +
    (plan.plan
      .map((p) => who(p.from) + " → " + who(p.to) + " " + cash(p.amount))
      .join("\n") || "All settled");
  return (
    <>
      <h2>Smart settlement</h2>
      <Flow t={t} plan={plan.plan} />
      <Statement t={t} actor={actor} />
      <button onClick={() => window.print()}>Print settlement report</button>
      <p>
        Individual expense plans:{" "}
        {t.expenses.reduce(
          (n, e) =>
            n +
            settlement(balances({ ...t, expenses: [e], payments: [] })).plan
              .length,
          0,
        )}{" "}
        transfers before reimbursements · {plan.plan.length} outstanding group
        transfers
      </p>
      <p>
        {cash(rows.reduce((v, r) => v + Math.max(0, r.outstanding), 0))}{" "}
        outstanding · {t.payments.filter((p) => p.status === "paid").length}{" "}
        confirmed
      </p>
      <div className="actions">
        <button
          onClick={() =>
            run(async () => {
              await navigator.clipboard.writeText(summary);
              tell("Summary copied");
            })
          }
        >
          Copy summary
        </button>
        <a
          target="_blank"
          rel="noreferrer"
          href={"https://wa.me/?text=" + encodeURIComponent(summary)}
        >
          Share on WhatsApp ↗
        </a>
        {typeof navigator.share === "function" && (
          <button onClick={() => run(() => navigator.share({ text: summary }))}>
            Share
          </button>
        )}
        <button
          onClick={() =>
            download(
              "settlement.csv",
              csv([
                ["From", "To", t.currency],
                ...plan.plan.map((p) => [
                  who(p.from),
                  who(p.to),
                  decimal(p.amount, t.currency),
                ]),
              ]),
              "text/csv",
            )
          }
        >
          Export CSV
        </button>
      </div>
      <p>
        {plan.exact ? "Exact minimum" : "Simplified greedy"} ·{" "}
        {plan.plan.length} pending payments
      </p>
      {!plan.plan.length && <article>All balances are settled.</article>}
      {plan.plan.map((p) => (
        <article className="row" key={p.from + p.to}>
          <span>
            {who(p.from)} → {who(p.to)} <b>{cash(p.amount)}</b>
          </span>
          {t.currency === "INR" && actor === p.from && upi.values?.[p.to] && (
            <a
              href={
                "upi://pay?" +
                new URLSearchParams({
                  pa: upi.values[p.to],
                  pn: who(p.to),
                  am: decimal(p.amount, "INR"),
                  cu: "INR",
                }).toString()
              }
            >
              Pay {who(p.to)} via UPI
            </a>
          )}
          {(actor === p.from ||
            (admin && (!member?.left || member.left >= now()))) && (
            <button
              onClick={() =>
                open(
                  "Record payment?",
                  <>
                    <p>
                      {who(p.from)} paid {who(p.to)} {cash(p.amount)}. This
                      records an existing payment.
                    </p>
                    <Form
                      fields={[
                        {
                          key: "amount",
                          label: "Amount received",
                          value: decimal(p.amount, t.currency),
                        },
                      ]}
                      submit="Confirm paid"
                      onSave={(v) =>
                        edit(
                          "Recorded payment",
                          (d) =>
                            confirmPayment(
                              d,
                              p,
                              actor,
                              units(v.amount, t.currency),
                            ),
                          false,
                          true,
                        )
                      }
                    />
                  </>,
                )
              }
            >
              Mark as paid
            </button>
          )}
        </article>
      ))}
      <h3>Confirmed payments</h3>
      {!t.payments.length && <p>No payments recorded.</p>}
      {t.payments.map((p) => (
        <p key={p.id}>
          {who(p.from)} → {who(p.to)} · {cash(p.amount)} ·{" "}
          {new Date(p.at).toLocaleString(undefined, {
            timeZone: t!.zone,
          })}{" "}
          · {p.status}{" "}
          {p.status === "paid" &&
            (admin || actor === p.from) &&
            (!member?.left || member.left >= now()) && (
              <button
                onClick={() =>
                  open(
                    "Reverse recorded payment?",
                    <button
                      onClick={() =>
                        edit(
                          "Reversed payment",
                          (d) => reversePayment(d, p.id, actor),
                          false,
                          true,
                        )
                      }
                    >
                      Confirm reversal
                    </button>,
                  )
                }
              >
                Reverse
              </button>
            )}
        </p>
      ))}
    </>
  );
}
