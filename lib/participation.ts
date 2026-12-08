import { type Trip, check, now, eligible } from "./domain";
export type Operation =
  "schedule" | "cancel" | "leave" | "rejoin" | "transfer" | "correction";
export function changeParticipation(
  t: Trip,
  actor: string,
  operation: Operation,
  departure?: string,
  target?: string,
) {
  const member = t.members.find((m) => m.id === actor);
  check(member, "Membership required");
  const at = now(),
    before = { ...member };
  if (operation === "transfer") {
    const next = t.members.find((m) => m.id === target);
    check(
      actor === t.admin &&
        next &&
        next.id !== actor &&
        !next.left &&
        next.joined <= at,
      "Choose another active member",
    );
    next.role = "admin";
    t.admin = next.id;
    return;
  }
  if (operation === "correction") return;
  if (operation === "rejoin") {
    check(
      member.left && member.left < at && t.status !== "completed",
      "Rejoining unavailable",
    );
    member.periods = [
      ...(member.periods ?? []),
      { joined: member.joined, left: member.left },
    ];
    member.joined = at;
    member.left = null;
    return;
  }
  check(actor !== t.admin, "Transfer ownership first");
  check(!member.left || member.left >= at, "Membership already ended");
  if (operation === "schedule")
    check(
      departure && departure > at && departure >= member.joined,
      "Choose a future departure",
    );
  member.left =
    operation === "schedule" ? departure! : operation === "leave" ? at : null;
  t.review = [
    ...new Set([
      ...t.review,
      ...t.expenses
        .filter((e) => eligible(member, e.at) !== eligible(before, e.at))
        .map((e) => e.id),
    ]),
  ];
}
