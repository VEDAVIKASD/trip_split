import { primaryPlan } from "../lib/contributions";
import {
  deleteExpense,
  money,
  saveExpense,
  uid,
  type Expense,
  type Trip,
} from "../lib/domain";
import ExpenseForm from "./ExpenseForm";
import { Statement } from "./Finance";
import type { EditTrip, OpenDialog } from "./workspaceActions";

type ExpenseListProps = {
  t: Trip;
  all: Expense[];
  actor: string;
  admin: boolean;
  locked: boolean;
  expense: (entry: Expense) => void;
  edit: EditTrip;
  open: OpenDialog;
};

export default function ExpenseList({
  t,
  all,
  actor,
  admin,
  locked,
  expense,
  edit,
  open,
}: ExpenseListProps) {
  const cash = (amount: number) => money(amount, t.currency);
  const who = (id: string) =>
    t.members.find((m) => m.id === id)?.name ?? "Unknown";
  return all.length ? (
    all.map((e) => {
      const transfers = primaryPlan(e.payments, e.shares);
      return (
        <article key={e.id}>
          <div className="row">
            <b>{e.title}</b>
            <strong>{cash(e.amount)}</strong>
          </div>
          <small>
            {e.category} · {e.kind} · Paid by{" "}
            {e.payments
              .map((p) => who(p.memberId) + " " + cash(p.amountMinor))
              .join(", ")}{" "}
            · {new Date(e.at).toLocaleString(undefined, { timeZone: t.zone })}
          </small>
          <details>
            <summary>Allocation details</summary>
            <Statement t={t} actor={actor} only={e} />
            <h4>Contributions</h4>
            {e.payments.map((p) => (
              <p key={p.memberId}>
                {who(p.memberId)} paid {cash(p.amountMinor)}
              </p>
            ))}
            <h4>Consumption</h4>
            {t.members.map((m) => (
              <p key={m.id}>
                {m.name} ·{" "}
                {e.participants.includes(m.id)
                  ? cash(e.shares[m.id])
                  : m.joined > e.at
                    ? "Joined after this expense"
                    : m.left && m.left < e.at
                      ? "Left before this expense"
                      : "Did not participate"}
              </p>
            ))}
            <h4>Primary-payer reimbursement</h4>
            <small>
              Expense-only preview. Record payments in the trip settlement
              ledger.
            </small>
            {transfers.map((p) => (
              <p key={p.from + p.to}>
                {who(p.from)} → {who(p.to)} · {cash(p.amount)}
              </p>
            ))}
            {!transfers.length && <p>Already balanced.</p>}
            {e.override && <p>Override · {e.override}</p>}
            {e.notes && <p>{e.notes}</p>}
            {e.stop && (
              <p>Stop · {t.stops.find((s) => s.id === e.stop)?.name}</p>
            )}
          </details>
          {t.review.includes(e.id) && (
            <p role="status">
              Participation dates changed. Review this allocation.
            </p>
          )}
          {!locked && (admin || e.actor === actor) && (
            <div className="actions">
              <button onClick={() => expense(e)}>Edit expense</button>
              <button
                onClick={() =>
                  open(
                    "Duplicate expense",
                    <ExpenseForm
                      t={t}
                      actor={actor}
                      e={{ ...e, id: uid(), actor, title: e.title + " (copy)" }}
                      save={(v, c) =>
                        edit("Duplicated expense", (d) =>
                          saveExpense(d, v, actor, c),
                        )
                      }
                    />,
                  )
                }
              >
                Duplicate expense
              </button>
              <button
                onClick={() =>
                  open(
                    "Delete " + e.title + "?",
                    <>
                      <p>
                        This removes the expense and its shares from the ledger.
                      </p>
                      <button
                        onClick={() =>
                          edit("Deleted expense", (d) =>
                            deleteExpense(d, e.id, actor),
                          )
                        }
                      >
                        Confirm deletion
                      </button>
                    </>,
                  )
                }
              >
                Delete
              </button>
              {admin && t.review.includes(e.id) && (
                <button
                  onClick={() =>
                    edit(
                      "Reviewed historical allocation",
                      (d) => {
                        d.review = d.review.filter((id) => id !== e.id);
                      },
                      true,
                    )
                  }
                >
                  Keep historical allocation
                </button>
              )}
            </div>
          )}
        </article>
      );
    })
  ) : (
    <p className="empty">No expenses to display.</p>
  );
}
