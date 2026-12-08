import { validate } from "./validation";
export { validate } from "./validation";
import { validateContributions } from "./contributions";
import { Trip, schema, check, now, uid, allocate } from "./domain";
const prefix = "tripsplit.v1.";
export interface Repository {
  list(): Promise<{ trips: Trip[]; errors: number }>;
  create(t: Trip): Promise<Trip>;
  update(
    t: Trip,
    actor: string,
    action: string,
    edit: (draft: Trip) => void,
  ): Promise<Trip>;
}
export class LocalRepository implements Repository {
  constructor(private storage: () => Storage = () => localStorage) {}
  async list() {
    const s = this.storage(),
      trips: Trip[] = [];
    let errors = 0;
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)!;
      if (k.startsWith(prefix))
        try {
          trips.push(validate(JSON.parse(s.getItem(k)!)));
        } catch {
          errors++;
        }
    }
    return {
      trips: trips.sort((a, b) => b.updated.localeCompare(a.updated)),
      errors,
    };
  }
  async create(t: Trip) {
    const s = this.storage();
    check(!s.getItem(prefix + t.id), "Trip already exists");
    t.activity.push({
      id: uid(),
      actor: t.admin,
      at: now(),
      action: "Created trip",
    });
    s.setItem(prefix + t.id, JSON.stringify(validate(t)));
    return t;
  }
  async update(
    t: Trip,
    actor: string,
    action: string,
    edit: (draft: Trip) => void,
  ) {
    const run = () => {
      const s = this.storage(),
        latest = validate(JSON.parse(s.getItem(prefix + t.id) ?? "null"));
      check(
        latest.revision === t.revision,
        "Trip changed in another tab. Reopen this form and try again.",
      );
      edit(latest);
      latest.revision++;
      latest.updated = now();
      latest.activity.unshift({ id: uid(), actor, at: latest.updated, action });
      s.setItem(prefix + t.id, JSON.stringify(validate(latest)));
      return latest;
    };
    return typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request(prefix + t.id, run)
      : run();
  }
}
import { connected, RemoteRepository } from "./remote";
export const repo: Repository = connected
  ? new RemoteRepository()
  : new LocalRepository();
