import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Trip, check, uid, now } from "./domain";
import type { Repository } from "./repository";
import { validate } from "./validation";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const connected = !!(url || key);
let client: SupabaseClient | undefined,
  userId = "",
  session: Promise<void> | undefined;
export function db() {
  check(url && key, "Configure both public Supabase settings");
  return (client ??= createClient(url, key));
}
export async function authenticate() {
  if (!session)
    session = (async () => {
      const c = db(),
        current = await c.auth.getSession();
      if (current.error) throw Error(current.error.message);
      let user = current.data.session?.user;
      if (!user) {
        const login = await c.auth.signInAnonymously();
        if (login.error) throw Error(login.error.message);
        user = login.data.user ?? undefined;
      }
      check(user, "Sign-in required");
      userId = user.id;
    })().catch((e) => {
      session = undefined;
      throw e;
    });
  await session;
}
const memberships = new Map<string, string>();
export function remoteActor(trip: string) {
  return memberships.get(trip) ?? "";
}
export async function rpc(name: string, args: Record<string, unknown>) {
  await authenticate();
  const result = await db().rpc(name, args);
  if (result.error) throw Error(result.error.message);
  return result.data;
}
export async function redeem(code: string, name: string) {
  return validate(await rpc("ts_join", { code, display_name: name.trim() }));
}
export class RemoteRepository implements Repository {
  async list() {
    await authenticate();
    const [trips, mine] = await Promise.all([
      db()
        .from("trips")
        .select("document")
        .order("updated_at", { ascending: false }),
      db().from("trip_members").select("trip_id,id").eq("account", userId),
    ]);
    if (trips.error || mine.error)
      throw Error((trips.error ?? mine.error)!.message);
    memberships.clear();
    mine.data!.forEach((m) => memberships.set(m.trip_id, m.id));
    return { trips: trips.data!.map((r) => validate(r.document)), errors: 0 };
  }
  async create(t: Trip) {
    return validate(await rpc("ts_create", { doc: validate(t) }));
  }
  async update(
    t: Trip,
    actor: string,
    action: string,
    edit: (d: Trip) => void,
  ) {
    const d = structuredClone(t);
    edit(d);
    d.updated = now();
    d.revision++;
    d.activity.unshift({ actor, id: uid(), at: d.updated, action });
    return validate(
      await rpc("ts_commit", {
        doc: validate(d),
        expected: t.revision,
        request_id: uid(),
      }),
    );
  }
}
export async function subscribeRemote(
  refresh: () => void,
  status: (s: string) => void,
) {
  await authenticate();
  const channel = db()
    .channel("trip-updates")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "trips" },
      () => refresh(),
    )
    .subscribe((s) => {
      status(
        s === "SUBSCRIBED"
          ? "Connected"
          : s === "CLOSED"
            ? "Disconnected"
            : "Reconnecting",
      );
      if (s === "SUBSCRIBED") refresh();
    });
  return () => {
    void db().removeChannel(channel);
  };
}
