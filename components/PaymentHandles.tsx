import { useEffect, useState } from "react";
import { connected, db, rpc } from "../lib/remote";
const valid = /^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$/;
export function usePaymentHandles(trip: string, active: boolean) {
  const [result, set] = useState<{
    trip: string;
    values: Record<string, string>;
  }>();
  const [problem, error] = useState("");
  const [version, reload] = useState(0);
  useEffect(() => {
    if (!trip || !active) return;
    let gone = false;
    async function read() {
      let values: Record<string, string>;
      if (connected) {
        const res = await db()
          .from("trip_payment_handles")
          .select("member_id,handle")
          .eq("trip_id", trip);
        if (res.error)
          throw Error(
            "Payment details unavailable. Check the connection and migration 003.",
          );
        values = Object.fromEntries(
          res.data.map((row) => [row.member_id, row.handle]),
        );
      } else values = JSON.parse(localStorage.getItem("upi." + trip) || "{}");
      if (!gone) {
        set({ trip, values });
        error("");
      }
    }
    const refresh = () => {
      void read().catch((e) => {
        if (!gone) {
          set(undefined);
          error(e.message);
        }
      });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      gone = true;
      window.removeEventListener("focus", refresh);
    };
  }, [trip, active, version]);
  const values = result?.trip === trip ? result.values : undefined;
  async function save(member: string, previous: string, value: string) {
    if (value && (!valid.test(value) || value.length > 100))
      throw Error("Enter a UPI ID such as name@bank.");
    if (connected) await rpc("ts_save_upi", { t: trip, previous, value });
    else {
      const key = "upi." + trip,
        entries = JSON.parse(localStorage.getItem(key) || "{}");
      if ((entries[member] || "") !== previous)
        throw Error("Your UPI ID changed. Reopen Members.");
      if (value) entries[member] = value;
      else delete entries[member];
      localStorage.setItem(key, JSON.stringify(entries));
    }
    reload((v) => v + 1);
  }
  return { values, problem, save };
}
export function UpiForm({
  value,
  save,
}: {
  value: string;
  save: (value: string) => Promise<void>;
}) {
  const [draft, change] = useState(value),
    [msg, status] = useState(""),
    [busy, wait] = useState(false);
  return (
    <article>
      <h3>Receive payments</h3>
      <p>Share your UPI ID with this trip. Clear it to remove it.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            await save(draft.trim());
            status("Payment details saved.");
          } catch (e) {
            status(e instanceof Error ? e.message : "Could not save.");
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Your UPI ID
          <input
            value={draft}
            maxLength={100}
            placeholder="name@bank"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <button disabled={busy || value === draft.trim()}>Save UPI ID</button>
        <small role="status">{msg}</small>
      </form>
    </article>
  );
}
