import { beforeAll, afterAll, test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { officialDemo, uid, type Trip } from "../lib/domain";
const pg = new PGlite();
const admin = uid(),
  guest = uid(),
  intruder = uid();
let trip: Trip;
async function login(id: string) {
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function commit(d: Trip, expected = d.revision - 1, key = uid()) {
  return (
    await pg.query<{ doc: Trip }>("select public.ts_commit($1,$2,$3) doc", [
      JSON.stringify(d),
      expected,
      key,
    ])
  ).rows[0].doc;
}
function draft(t: Trip, actor = t.admin) {
  const d = structuredClone(t);
  d.revision++;
  d.activity.unshift({
    id: uid(),
    actor,
    at: new Date().toISOString(),
    action: "Updated trip",
  });
  return d;
}
beforeAll(async () => {
  await pg.exec(
    "create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;",
  );
  await pg.exec(readFileSync("supabase/migrations/001_tripsplit.sql", "utf8"));
  await pg.exec(
    readFileSync(
      "supabase/migrations/002_location_participation_and_parity.sql",
      "utf8",
    ),
  );
  await pg.exec(readFileSync("supabase/migrations/003_trip_upi.sql", "utf8"));
  for (const id of [admin, guest, intruder])
    await pg.query("insert into auth.users values($1)", [id]);
  await pg.exec("set role authenticated");
  await login(admin);
  trip = (
    await pg.query<{ d: Trip }>("select ts_create($1) d", [
      JSON.stringify(officialDemo()),
    ])
  ).rows[0].d;
}, 30000);
afterAll(() => pg.close());
test("RLS scopes trip data and blocks direct client writes", async () => {
  await login(intruder);
  expect((await pg.query("select * from trips")).rows).toHaveLength(0);
  expect((await pg.query("select * from expense_payments")).rows).toHaveLength(
    0,
  );
  await expect(pg.query("update trips set revision=0")).rejects.toThrow();
  await login(admin);
  expect((await pg.query("select * from expense_shares")).rows).toHaveLength(
    10,
  );
});
test("invite redemption creates a server-timestamped unique membership", async () => {
  await login(guest);
  const join = async () =>
    (
      await pg.query<{ d: Trip }>("select ts_join($1,$2) d", [
        trip.invite,
        "Guest",
      ])
    ).rows[0].d;
  trip = await join();
  expect(trip.members.at(-1)?.userId).toBe(guest);
  expect((await join()).revision).toBe(trip.revision);
  expect((await pg.query("select * from trips")).rows).toHaveLength(1);
});
test("payment handles belong to the authenticated traveller and preserve the ledger", async () => {
  await login(admin);
  await pg.query("select ts_save_upi($1,'','aman@bank')", [trip.id]);
  await login(guest);
  const handles = await pg.query(
    "select handle,member_id from trip_payment_handles",
  );
  expect(handles.rows).toEqual([
    { handle: "aman@bank", member_id: trip.admin },
  ]);
  await expect(
    pg.query("select ts_save_upi($1,'aman@bank','guest@bank')", [trip.id]),
  ).rejects.toThrow(/changed/);
  await expect(
    pg.query("update trip_payment_handles set handle='guest@bank'"),
  ).rejects.toThrow();
  await login(intruder);
  expect(
    (await pg.query("select * from trip_payment_handles")).rows,
  ).toHaveLength(0);
  await expect(
    pg.query("select ts_save_upi($1,'','outsider@bank')", [trip.id]),
  ).rejects.toThrow();
  await login(admin);
  await pg.query("select ts_save_upi($1,'aman@bank','')", [trip.id]);
  expect(
    (await pg.query("select * from trip_payment_handles")).rows,
  ).toHaveLength(0);
  expect(
    (await pg.query("select revision from trips where id=$1", [trip.id]))
      .rows[0],
  ).toMatchObject({ revision: trip.revision });
});
test("member cannot promote themselves or edit another person’s expense", async () => {
  await login(guest);
  const id = trip.members.at(-1)!.id;
  let d = draft(trip, id);
  d.members.at(-1)!.role = "admin";
  await expect(commit(d)).rejects.toThrow(/Administrator/);
  d = draft(trip, id);
  d.expenses[0].title = "Edited";
  await expect(commit(d)).rejects.toThrow(/author/);
});
test("atomic funding validation rolls back and revisions reject stale writes", async () => {
  await login(admin);
  const bad = draft(trip);
  bad.expenses[0].payments[0].amountMinor = 1;
  await expect(commit(bad)).rejects.toThrow(/allocation/);
  const d = draft(trip);
  d.name = "Updated";
  const key = uid();
  const saved = await commit(d, trip.revision, key);
  expect((await commit(d, trip.revision, key)).revision).toBe(saved.revision);
  await expect(commit(d)).rejects.toThrow(/Conflict/);
  trip = saved;
});
test("joined member can submit a valid multi-payer expense and another session reads both contributions", async () => {
  await login(guest);
  const id = trip.members.find((m) => m.userId === guest)!.id;
  const d = draft(trip, id),
    e = structuredClone(d.expenses[1]);
  e.id = uid();
  e.actor = id;
  e.title = "Shared dinner";
  e.payments = [
    { memberId: d.admin, amountMinor: 70000 },
    { memberId: id, amountMinor: 170000 },
  ];
  d.expenses.push(e);
  trip = await commit(d);
  await login(admin);
  const view = await pg.query(
    "select member_id,amount_minor from expense_payments where expense_id=$1",
    [e.id],
  );
  expect(view.rows).toHaveLength(2);
});
test("allocation review required after changing membership dates", async () => {
  await login(admin);
  const d = draft(trip);
  d.members[1].joined = "2026-12-03T00:00:00.000Z";
  await expect(commit(d)).rejects.toThrow(/review/);
});
test("ineligible consumption cannot be saved by a member", async () => {
  await login(guest);
  const m = trip.members.find((m) => m.userId === guest)!;
  const d = draft(trip, m.id);
  const e = d.expenses.at(-1)!;
  e.participants = [m.id];
  e.shares = { [m.id]: e.amount };
  await expect(commit(d)).rejects.toThrow(/Eligibility/);
});
test("partial settlement persists transactionally without changing expenditure", async () => {
  await login(admin);
  const { balances, settlement, confirmPayment } =
    await import("../lib/domain");
  const d = draft(trip),
    p = settlement(balances(d)).plan[0];
  confirmPayment(d, p, d.admin, 100);
  const next = await commit(d);
  expect(next.expenses).toEqual(trip.expenses);
  expect(next.payments.at(-1)?.amount).toBe(100);
  trip = next;
});

test("self-service updates preserve one membership across a participation gap", async () => {
  await login(guest);
  const id = trip.members.find((m) => m.userId === guest)!.id;
  const act = async (op: string, date: string | null = null) =>
    (
      await pg.query<{ d: Trip }>("select ts_participation($1,$2,$3,$4) d", [
        trip.id,
        trip.revision,
        op,
        date,
      ])
    ).rows[0].d;
  await expect(act("schedule", "1999-01-01")).rejects.toThrow(
    /future departure/,
  );
  trip = await act("schedule", "2099-01-01");
  expect(trip.members.find((m) => m.id === id)?.left).toMatch(/^2099/);
  trip = await act("cancel");
  expect(trip.members.find((m) => m.id === id)?.left).toBeNull();
  const expenses = trip.expenses;
  trip = await act("leave");
  expect(trip.expenses).toEqual(expenses);
  const stale = draft(trip, id);
  stale.stops[0].notes = "Former member edit";
  await expect(commit(stale)).rejects.toThrow(/Former members/);
  trip = (
    await pg.query<{ d: Trip }>("select ts_join($1,$2) d", [
      trip.invite,
      "Guest",
    ])
  ).rows[0].d;
  expect(
    trip.members.filter((m) => m.userId === guest).map((m) => m.id),
  ).toEqual([id]);
  expect(trip.members.find((m) => m.id === id)?.periods).toHaveLength(1);
});
