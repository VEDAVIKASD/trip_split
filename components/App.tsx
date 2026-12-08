"use client";
import { rpc } from "../lib/remote";
import { changeParticipation, type Operation } from "../lib/participation";
import { applyPlace } from "./common";
import { modes } from "../lib/domain";
import { zonedLocal, zonedIso } from "./common";
import { Statement, Flow, Timeline, Simulator } from "./Finance";
import Invite from "./Invite";
import { usePaymentHandles, UpiForm } from "./PaymentHandles";
import Landing from "./landing/Landing";
import { officialDemo } from "../lib/domain";
import { connected, remoteActor, subscribeRemote, redeem } from "../lib/remote";
import {
  walkLabels,
  walkAction,
  startWalk,
  addSharedBill,
} from "../lib/walkthrough";
import { useEffect, useRef, useState } from "react";
import {
  Compass,
  MapPin,
  ArrowUpRight,
  Plus,
  Route as RouteIcon,
} from "lucide-react";
import {
  Trip,
  Member,
  Expense,
  demo,
  newTrip,
  uid,
  now,
  money,
  decimal,
  units,
  cats,
  balances,
  settlement,
  authorize,
  check,
  eligible,
  saveExpense,
} from "../lib/domain";
import { repo, validate } from "../lib/repository";
import { useTrips } from "../lib/store";
import { Field, Form, Dialog, iso, local, SkipLink } from "./common";
import ExpenseForm from "./ExpenseForm";
import ExpenseList from "./ExpenseList";
import Route from "./Route";
import Analytics from "./Analytics";
import Settlement from "./Settlement";
import Settings from "./Settings";
const sections = [
  "Overview",
  "Itinerary",
  "Members",
  "Expenses",
  "Balances",
  "Analytics",
  "Simulator",
  "Settlement",
  "Settings",
];
const path = () =>
  decodeURI(
    location.hash.startsWith("#/") ? location.hash.slice(1) : location.pathname,
  );
const href = (p: string) =>
  location.protocol === "file:" ||
  document.documentElement.dataset.portable === "true"
    ? "#" + p
    : p;
function nav(p: string) {
  if (
    document.querySelector("form[data-dirty=true]") &&
    !window.confirm("Discard your unsaved form changes?")
  )
    return;
  history.pushState(null, "", href(p));
  dispatchEvent(new Event("popstate"));
  window.scrollTo(0, 0);
}
export default function App() {
  const { trips, ready, error, refresh } = useTrips();
  const [locationPath, setPath] = useState("/"),
    [identity, switchId] = useState(""),
    [modal, setModal] = useState<{
      title: string;
      body: React.ReactNode;
    } | null>(null),
    [notice, tell] = useState(""),
    [problem, fail] = useState(""),
    [search, searchFor] = useState(""),
    [status, filter] = useState("All statuses"),
    [simDate, simulateDate] = useState(""),
    [menu, showMenu] = useState(false),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [payer, setPayer] = useState(""),
    [day, setDay] = useState(""),
    [ascending, sort] = useState(false);
  const [dark, setDark] = useState(false),
    [syncStatus, setSync] = useState("Connecting"),
    [person, choosePerson] = useState(""),
    [kind, chooseKind] = useState("");
  useEffect(() => {
    setDark(localStorage.getItem("ts.theme") === "dark");
    if (!connected) return;
    let end: (() => void) | undefined,
      gone = false;
    subscribeRemote(refresh, setSync)
      .then((fn) => {
        if (gone) fn();
        else end = fn;
      })
      .catch(() => setSync("Disconnected"));
    const timer = setInterval(refresh, 20000);
    window.addEventListener("online", refresh);
    return () => {
      gone = true;
      end?.();
      clearInterval(timer);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  function toggleTheme() {
    localStorage.setItem("ts.theme", dark ? "light" : "dark");
    setDark(!dark);
  }
  useEffect(() => {
    function sync() {
      const dest = path(),
        code = new URLSearchParams(location.search || dest.split("?")[1]).get(
          "code",
        );
      setPath(
        code && /^\/trips?\//.test(dest)
          ? "/join/" + encodeURIComponent(code)
          : dest.replace(/^\/trip\//, "/trips/"),
      );
      choosePerson("");
      chooseKind("");
      setModal(null);
      showMenu(false);
      fail("");
      setQuery("");
      setCategory("");
      setPayer("");
      setDay("");
    }
    sync();
    void refresh();
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);
  const [, area, id, tab = "overview"] = locationPath.split("/"),
    t = trips.find((x) => x.id === id),
    section = sections.find((s) => s.toLowerCase() === tab);
  const previousPath = useRef(locationPath);
  useEffect(() => {
    if (previousPath.current === locationPath || !ready) return;
    previousPath.current = locationPath;
    if (!modal)
      document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [locationPath, ready, modal]);
  useEffect(() => {
    switchId(t ? (sessionStorage.getItem("actor." + t.id) ?? t.admin) : "");
    simulateDate(t ? (sessionStorage.getItem("sim." + t.id) ?? "") : "");
  }, [t?.id, t?.admin]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => tell(""), 3500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function open(title: string, body: React.ReactNode) {
    fail("");
    setModal({ title, body });
  }
  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      fail("");
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      if (connected) void refresh();
    }
  }
  function goTrip(t: Trip, tab = "overview") {
    nav("/trip/" + t.id + "/" + tab);
  }
  const upi = usePaymentHandles(
    t?.id ?? "",
    section === "Members" && t?.currency === "INR",
  );
  const actor = connected
      ? t
        ? remoteActor(t.id)
        : ""
      : (t?.members.find((m) => m.id === identity)?.id ?? t?.admin ?? ""),
    admin = t?.members.find((m) => m.id === actor)?.role === "admin",
    member = t?.members.find((x) => x.id === actor),
    locked =
      !t || t.status === "completed" || !!(member?.left && member.left < now());
  async function edit(
    action: string,
    fn: (d: Trip) => void,
    adminOnly = false,
    closed = false,
  ) {
    if (!t) return;
    await run(async () => {
      await repo.update(t, actor, action, (d) => {
        if (action !== "Recorded payment")
          authorize(d, actor, adminOnly, closed);
        fn(d);
      });
      await refresh();
      setModal(null);
      tell(action);
    });
  }
  async function participation(
    operation: Operation,
    departure?: string,
    target?: string,
    note?: string,
  ) {
    if (!t) return;
    await run(async () => {
      if (connected)
        await rpc("ts_participation", {
          t: t.id,
          expected: t.revision,
          operation,
          departure: departure ?? null,
          target: target ?? null,
          note: note ?? null,
        });
      else
        await repo.update(
          t,
          actor,
          "Participation · " + operation + (note ? " · " + note : ""),
          (d) => changeParticipation(d, actor, operation, departure, target),
        );
      await refresh();
      setModal(null);
      tell("Participation updated");
    });
  }
  function participationCard() {
    if (!t || !member) return null;
    const former = !!member.left && member.left < now();
    const ledger = balances(t).find((x) => x.id === actor)!;
    function schedule() {
      open(
        "Schedule departure",
        <Form
          fields={[
            {
              key: "at",
              label: "Departure · " + t!.zone,
              type: "datetime-local",
              value: member?.left ? zonedLocal(member.left, t!.zone) : "",
            },
          ]}
          onSave={(v) => participation("schedule", zonedIso(v.at, t!.zone))}
        />,
      );
    }
    return (
      <article>
        <h3>My Participation</h3>
        <p>
          {former ? "Former member" : "Active member"} · Joined{" "}
          {zonedLocal(member.joined, t.zone)}
          {member.left
            ? " · " +
              (former ? "Left " : "Planned departure ") +
              zonedLocal(member.left, t.zone)
            : ""}
        </p>
        <p>
          Consumed {cash(ledger.used)} · Outstanding {cash(ledger.outstanding)}
        </p>
        <div className="actions">
          {former ? (
            <button
              disabled={t.status === "completed"}
              onClick={() => participation("rejoin")}
            >
              Rejoin trip
            </button>
          ) : actor === t.admin ? (
            <button
              onClick={() =>
                open(
                  "Transfer ownership",
                  <div>
                    {t.members
                      .filter(
                        (m) => m.id !== actor && !m.left && m.joined <= now(),
                      )
                      .map((m) => (
                        <button
                          key={m.id}
                          onClick={() =>
                            participation("transfer", undefined, m.id)
                          }
                        >
                          Transfer to {m.name}
                        </button>
                      ))}
                    {t.members.length === 1 && (
                      <p>Invite another member first.</p>
                    )}
                  </div>,
                )
              }
            >
              Transfer ownership
            </button>
          ) : (
            <>
              <button onClick={schedule}>
                {member.left
                  ? "Change planned departure"
                  : "Schedule departure"}
              </button>
              {member.left && (
                <button onClick={() => participation("cancel")}>
                  Cancel planned departure
                </button>
              )}
              <button
                onClick={() =>
                  open(
                    "Leave " + t.name + "?",
                    <>
                      <p>
                        Effective immediately ({zonedLocal(now(), t.zone)}).
                        Consumed {cash(ledger.used)}. Outstanding{" "}
                        {cash(ledger.outstanding)}. Your existing expenses and
                        debts remain recorded.
                      </p>
                      <div className="actions">
                        <button onClick={() => participation("leave")}>
                          Leave now
                        </button>
                        <button onClick={schedule}>Schedule departure</button>
                        <button onClick={() => setModal(null)}>Cancel</button>
                      </div>
                    </>,
                  )
                }
              >
                Leave Trip
              </button>
            </>
          )}
          <button
            onClick={() =>
              open(
                "Request participation correction",
                <Form
                  fields={[
                    {
                      key: "note",
                      label: "Requested correction",
                      type: "textarea",
                    },
                  ]}
                  submit="Send request"
                  onSave={(v) =>
                    participation("correction", undefined, undefined, v.note)
                  }
                />,
              )
            }
          >
            Request date correction
          </button>
        </div>
      </article>
    );
  }
  function identityTo(t: Trip, id: string) {
    sessionStorage.setItem("actor." + t.id, id);
    switchId(id);
  }
  const basics: Field[] = [
    { key: "name", label: "Trip name" },
    { key: "origin", label: "Origin", type: "location" },
    { key: "destination", label: "Destination", type: "location" },
    { key: "start", label: "Start date", type: "date" },
    { key: "end", label: "End date", type: "date" },
    {
      key: "currency",
      label: "Base currency",
      options: ["INR", "USD", "EUR", "GBP", "JPY", "KWD"],
    },
    {
      key: "zone",
      label: "Time zone",
      value: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    { key: "budget", label: "Budget (optional)", optional: true },
    {
      key: "description",
      label: "Description",
      type: "textarea",
      optional: true,
    },
  ];
  function join(code = "") {
    return (
      <Form
        submit="Join trip"
        fields={[
          { key: "code", label: "Invite code", value: code },
          { key: "name", label: "Your display name" },
        ]}
        onSave={(v) =>
          run(async () => {
            if (connected) {
              const joined = await redeem(
                v.code.trim().split("/").at(-1)!,
                v.name,
              );
              await refresh();
              document.querySelector("form")?.removeAttribute("data-dirty");
              goTrip(joined);
              return;
            }
            const trip = trips.find(
              (x) => x.invite === v.code.trim().split("/").at(-1),
            );
            check(trip, "Invite code is unavailable in this browser");
            const mid = uid();
            await repo.update(trip, mid, "Joined trip", (d) => {
              check(d.status !== "completed", "This trip is closed");
              addMember(d, v.name, now(), mid);
            });
            identityTo(trip, mid);
            await refresh();
            document.querySelector("form")?.removeAttribute("data-dirty");
            goTrip(trip);
          })
        }
      />
    );
  }
  function addMember(d: Trip, name: string, joined: string, id = uid()) {
    check(
      name.trim() &&
        !d.members.some(
          (m) => m.name.toLowerCase() === name.trim().toLowerCase(),
        ),
      "Choose a unique display name for this local identity",
    );
    const userId = uid();
    d.users.push({ id: userId, displayName: name.trim(), created: now() });
    d.members.push({
      id,
      userId,
      name: name.trim(),
      role: "member",
      joined,
      left: null,
    });
  }
  const who = (id: string) =>
      t?.members.find((m) => m.id === id)?.name ?? "Unknown",
    cash = (n: number) => money(n, t!.currency),
    rows = t ? balances(t) : [],
    personalBalance = rows.find((r) => r.id === actor)?.outstanding ?? 0,
    plan = settlement(rows),
    total = t?.expenses.reduce((s, e) => s + e.amount, 0) ?? 0;
  function expense(e?: Expense, initial?: { stop: string; title: string }) {
    if (t)
      open(
        e ? "Edit expense" : "Add expense",
        <ExpenseForm
          t={t}
          actor={actor}
          e={e}
          initial={initial}
          simulatedAt={
            !connected && simDate ? zonedIso(simDate, t.zone) : undefined
          }
          save={(v, c) =>
            edit(
              (e ? "Edited expense" : "Added expense") +
                (v.override ? " · eligibility override: " + v.override : ""),
              (d) => saveExpense(d, v, actor, c),
            )
          }
        />,
      );
  }
  function manage(m?: Member) {
    open(
      m ? "Participation dates" : "Add member",
      <Form
        fields={[
          ...(!m ? [{ key: "name", label: "Display name" }] : []),
          {
            key: "joined",
            label: "Joined · " + t!.zone,
            type: "datetime-local",
            value: zonedLocal(m?.joined ?? now(), t!.zone),
          },
          ...(m
            ? [
                {
                  key: "left",
                  label: "Left · " + t!.zone + " (blank if active)",
                  type: "datetime-local",
                  value: zonedLocal(m.left ?? "", t!.zone),
                  optional: true,
                },
              ]
            : []),
        ]}
        onSave={(v) =>
          edit(
            m ? "Updated participation dates" : "Added member",
            (d) => {
              if (!m) return addMember(d, v.name, zonedIso(v.joined, t!.zone));
              const p = d.members.find((x) => x.id === m.id)!;
              const before = { ...p };
              p.joined = zonedIso(v.joined, t!.zone);
              p.left = v.left ? zonedIso(v.left, t!.zone) : null;
              check(
                !p.left || p.left >= p.joined,
                "Leave time precedes join time",
              );
              check(
                !p.left || p.role !== "admin",
                "The administrator must remain active",
              );
              d.review = [
                ...new Set([
                  ...d.review,
                  ...d.expenses
                    .filter((e) => eligible(before, e.at) !== eligible(p, e.at))
                    .map((e) => e.id),
                ]),
              ];
            },
            true,
          )
        }
      />,
    );
  }
  const sorted = t
      ? [...t.expenses].sort((a, b) => b.at.localeCompare(a.at))
      : [],
    list = area !== "join" && (!area || (area === "trips" && !id));
  async function launch(walk = false) {
    await run(async () => {
      let trip = walk ? undefined : trips.find((x) => x.demo);
      if (!trip) trip = await repo.create(walk ? startWalk() : officialDemo());
      await refresh();
      goTrip(trip);
    });
  }
  if (ready && locationPath === "/")
    return (
      <>
        {(problem || error) && <p role="alert">{problem || error}</p>}
        <Landing
          launch={() => void launch()}
          create={() => nav("/trips/new")}
          trips={() => nav("/trips")}
          walk={() => void launch(true)}
        />
      </>
    );
  return (
    <div className={t ? "workspace" : "dashboard"}>
      <SkipLink />
      <header className="top">
        <div>
          <Compass size={25} />
          <button onClick={() => nav("/trips")} className="brand">
            TripSplit
          </button>
        </div>
        <div>
          <span role="status">
            {connected ? syncStatus : "Local demo mode"}
          </span>
          {t && (
            <button
              className="mobile-menu"
              aria-label="Toggle trip menu"
              aria-controls="trip-sidebar"
              aria-expanded={menu}
              onClick={() => showMenu(!menu)}
            >
              Menu
            </button>
          )}
          <button
            onClick={toggleTheme}
            aria-label="Dark theme"
            aria-pressed={dark}
          >
            {dark ? "☀" : "◐"}
          </button>
        </div>
      </header>
      {t && (
        <aside
          id="trip-sidebar"
          aria-label="Trip workspace"
          className={"rail" + (menu ? " opened" : "")}
        >
          <button className="word" onClick={() => nav("/")}>
            <Compass />
            TripSplit
          </button>
          <label>
            Trip workspace
            <select
              aria-label="Switch trip"
              value={t.id}
              onChange={(e) =>
                goTrip(trips.find((x) => x.id === e.target.value)!)
              }
            >
              {trips.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          {sections.map((s, i) => (
            <button
              key={s}
              aria-current={s === section ? "page" : undefined}
              onClick={() => goTrip(t, s.toLowerCase())}
            >
              <span aria-hidden="true">
                {["⌂", "↝", "♧", "▤", "⇌", "▥", "✓", "⚙"][i]}
              </span>
              {s}
            </button>
          ))}
          <div className="rail-foot">
            <button onClick={toggleTheme}>
              {dark ? "Light theme" : "Dark theme"}
            </button>
            <small>
              {member?.name} · {member?.role}
            </small>
          </div>
        </aside>
      )}
      <main id="main-content" tabIndex={-1}>
        {error && <p role="alert">{error}</p>}
        {problem && !modal && <p role="alert">{problem}</p>}
        {!ready ? (
          <p role="status">Loading trips…</p>
        ) : list ? (
          <>
            <div className="title">
              <div>
                <small>WORKSPACE</small>
                <h1>My trips</h1>
              </div>
              <div className="actions">
                <button onClick={() => nav("/join")}>Join trip</button>
                <button className="primary" onClick={() => nav("/trips/new")}>
                  <Plus size={16} />
                  Create trip
                </button>
              </div>
            </div>
            <div className="filters">
              <input
                aria-label="Search trips"
                placeholder="Search trips or destinations"
                value={search}
                onChange={(e) => searchFor(e.target.value)}
              />
              <select
                aria-label="Status filter"
                value={status}
                onChange={(e) => filter(e.target.value)}
              >
                {["All statuses", "planning", "ongoing", "completed"].map(
                  (x) => (
                    <option key={x}>{x}</option>
                  ),
                )}
              </select>
            </div>
            <div className="cards">
              {trips
                .filter(
                  (x) =>
                    (status === "All statuses" || x.status === status) &&
                    (x.name + " " + x.destination)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                )
                .map((x) => (
                  <article key={x.id}>
                    <small>
                      {x.demo ? "DEMO · " : ""}
                      {x.status.toUpperCase()}
                    </small>
                    <h2>{x.name}</h2>
                    <p>
                      {x.origin} → {x.destination}
                    </p>
                    <small>
                      {x.start} — {x.end}
                    </small>
                    <p>
                      {
                        x.members.filter((m) => !m.left || m.left >= now())
                          .length
                      }{" "}
                      active members ·{" "}
                      {money(
                        x.expenses.reduce((s, e) => s + e.amount, 0),
                        x.currency,
                      )}{" "}
                      spent
                    </p>
                    <div className="stack">
                      {x.members
                        .filter((m) => !m.left || m.left >= now())
                        .slice(0, 5)
                        .map((m) => (
                          <i key={m.id} title={m.name}>
                            {m.name[0]}
                          </i>
                        ))}
                    </div>
                    {x.budget !== null && (
                      <p>
                        Budget used ·{" "}
                        {Math.round(
                          (100 * x.expenses.reduce((n, e) => n + e.amount, 0)) /
                            x.budget,
                        )}
                        %
                      </p>
                    )}
                    <button onClick={() => goTrip(x)}>
                      Open trip <ArrowUpRight size={15} />
                    </button>
                  </article>
                ))}
            </div>
            {!trips.length && (
              <p>
                Create a trip to start planning, or explore the worked example
                below.
              </p>
            )}
            <article className="demo">
              <RouteIcon size={30} />
              <div>
                <small>DEMONSTRATION TRIP</small>
                <h2>Rajasthan Trip</h2>
                <p>Delhi → Jaipur → Pushkar → Udaipur</p>
              </div>
              <button
                onClick={() =>
                  run(async () => {
                    let x = trips.find((t) => t.demo);
                    if (!x) {
                      x = await repo.create(officialDemo());
                      await refresh();
                    }
                    goTrip(x);
                  })
                }
              >
                Open demo <ArrowUpRight size={16} />
              </button>
            </article>
            <button onClick={() => void launch(true)}>
              Walk through the scenario
            </button>
            {connected && (
              <label>
                Import local trip JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      void run(async () => {
                        const d = validate(JSON.parse(await f.text()));
                        await repo.create(d);
                        await refresh();
                        goTrip(d);
                      });
                  }}
                />
              </label>
            )}
          </>
        ) : area === "join" ? (
          <>
            <h1>Join a trip</h1>
            <p>
              {connected
                ? "Redeem an invitation to join your group’s shared trip."
                : "Use an invitation for a trip saved in this browser."}
            </p>
            {join(id)}
          </>
        ) : area === "trips" && id === "new" ? (
          <>
            <h1>Create trip</h1>
            <Form
              fields={[
                ...basics,
                {
                  key: "firstMode",
                  label: "Origin → Travel mode → Destination",
                  travel: true,
                  options: [...modes],
                },
                { key: "owner", label: "Administrator name" },
              ]}
              submit="Create trip"
              onSave={(v) =>
                run(async () => {
                  const x = newTrip(
                    v.name,
                    v.origin,
                    v.destination,
                    v.start,
                    v.end,
                    v.owner,
                  );
                  applyPlace(x.stops[0], v.origin, v.originPlace);
                  applyPlace(
                    x.stops.at(-1)!,
                    v.destination,
                    v.destinationPlace,
                  );
                  x.legs[0].mode = v.firstMode as (typeof modes)[number];
                  x.currency = v.currency as Trip["currency"];
                  x.description = v.description;
                  x.zone = v.zone;
                  x.budget = v.budget ? units(v.budget, x.currency) : null;
                  const saved = await repo.create(x);
                  await refresh();
                  document.querySelector("form")?.removeAttribute("data-dirty");
                  goTrip(saved);
                  open("Invite your travellers", <Invite trip={saved} />);
                })
              }
            />
          </>
        ) : area === "trips" && t && section ? (
          <>
            <button className="back" onClick={() => nav("/trips")}>
              ← My trips
            </button>
            <div className="title">
              <div>
                <small>
                  {t.demo ? "DEMO TRIP · " : ""}
                  {t.status.toUpperCase()}
                </small>
                <h1>{t.name}</h1>
                <p>
                  <MapPin size={15} /> {t.origin} → {t.destination} · {t.start}{" "}
                  — {t.end}
                </p>
              </div>
              {connected ? (
                <b>
                  {member?.name} · {member?.role}
                </b>
              ) : (
                <label>
                  Local test identity
                  <select
                    aria-label="Local test identity"
                    value={actor}
                    onChange={(e) => identityTo(t, e.target.value)}
                  >
                    {t.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.role}
                        {m.left ? " · inactive" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {!locked && (
              <button
                className="primary sticky-expense"
                onClick={() => expense()}
              >
                + Expense
              </button>
            )}
            <div className="summary-strip">
              <span>
                Trip spending <b>{cash(total)}</b>
              </span>
              <span>
                {personalBalance > 0
                  ? "You receive"
                  : personalBalance < 0
                    ? "You owe"
                    : "Your balance"}{" "}
                <b>{cash(Math.abs(personalBalance))}</b>
              </span>
              <span>{plan.plan.length} transfers left</span>
              <span>
                Budget remaining{" "}
                <b>{t.budget === null ? "—" : cash(t.budget - total)}</b>
              </span>
              <button onClick={() => goTrip(t, "members")}>Invite</button>
              {!locked && section !== "Expenses" && section !== "Overview" && (
                <button onClick={() => expense()}>Add expense</button>
              )}
            </div>
            {t.walkStep !== undefined && t.walkStep < 7 && admin && !locked && (
              <article className="guide">
                <small>GUIDED SCENARIO · {t.walkStep + 1}/7</small>
                <h3>{walkLabels[t.walkStep]}</h3>
                <button
                  onClick={async () => {
                    const n = t.walkStep!;
                    await edit(walkLabels[n], (d) => walkAction(d, actor));
                    goTrip(
                      t,
                      n === 5
                        ? "balances"
                        : n === 6
                          ? "settings"
                          : n === 0
                            ? "itinerary"
                            : n === 2
                              ? "members"
                              : "expenses",
                    );
                  }}
                >
                  Continue walkthrough
                </button>
              </article>
            )}
            <nav aria-label="Trip sections">
              {sections.map((s) => (
                <a
                  key={s}
                  aria-current={section === s ? "page" : undefined}
                  href={href("/trips/" + t.id + "/" + s.toLowerCase())}
                  onClick={(e) => {
                    e.preventDefault();
                    goTrip(t, s.toLowerCase());
                  }}
                >
                  {s}
                </a>
              ))}
            </nav>
            {section === "Overview" && (
              <>
                <h2>Trip overview</h2>
                {participationCard()}
                <article>
                  <h3>Trip setup</h3>
                  {[
                    [
                      t.stops[0].lat !== null && t.stops.at(-1)!.lat !== null,
                      "Map origin and destination",
                      "itinerary",
                    ],
                    [
                      t.legs.every((l) => l.mode !== "Unconfigured"),
                      "Configure transportation",
                      "itinerary",
                    ],
                    [t.members.length > 1, "Invite members", "members"],
                    [
                      t.stops.length > 2,
                      "Add an intermediate stop",
                      "itinerary",
                    ],
                    [t.budget != null, "Set an optional budget", "settings"],
                    [
                      t.expenses.length > 0,
                      "Add your first expense",
                      "expenses",
                    ],
                  ].map(([done, label, tab]) => (
                    <p key={String(label)}>
                      <button onClick={() => goTrip(t, String(tab))}>
                        {done ? "✓" : "○"} {label}
                      </button>
                    </p>
                  ))}
                </article>
                {t.status === "completed" && (
                  <details>
                    <summary>Final trip report</summary>
                    <Analytics t={t} />
                    <Flow t={t} plan={plan.plan} />
                    <Statement t={t} actor={actor} />
                    <button onClick={() => window.print()}>Print report</button>
                  </details>
                )}
                <p>{t.description}</p>
                <div className="metrics">
                  {[
                    ["Total expenditure", cash(total)],
                    [
                      "Active members",
                      t.members.filter((m) => !m.left || m.left >= now())
                        .length,
                    ],
                    [
                      "Your net balance",
                      cash(rows.find((r) => r.id === actor)?.net ?? 0),
                    ],
                    [
                      "Budget remaining",
                      t.budget !== null ? cash(t.budget - total) : "Unset",
                    ],
                  ].map(([k, v]) => (
                    <article key={k}>
                      <small>{k}</small>
                      <strong>{v}</strong>
                    </article>
                  ))}
                </div>
                <p>
                  {(() => {
                    const today = new Date().toLocaleDateString("en-CA", {
                        timeZone: t.zone,
                      }),
                      days = (a: string, b: string) =>
                        Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
                    return today < t.start
                      ? days(t.start, today) + " days until departure"
                      : today > t.end
                        ? days(today, t.end) + " days since trip ended"
                        : "Day " +
                          (1 + days(today, t.start)) +
                          " of " +
                          (1 + days(t.end, t.start));
                  })()}{" "}
                  · {t.zone}
                </p>
                <div className="actions">
                  {!locked && (
                    <button className="primary" onClick={() => expense()}>
                      Add expense
                    </button>
                  )}
                  <button onClick={() => goTrip(t, "itinerary")}>
                    Plan stops
                  </button>
                  {admin && !locked && (
                    <button onClick={() => manage()}>Add member</button>
                  )}
                </div>
                <h3>Upcoming stops</h3>
                {t.stops
                  .filter(
                    (s) =>
                      s.arrival &&
                      s.arrival >=
                        new Date()
                          .toLocaleString("sv-SE", { timeZone: t.zone })
                          .replace(" ", "T"),
                  )
                  .map((s) => (
                    <p key={s.id}>
                      {s.name} · {s.arrival.replace("T", " ")}
                    </p>
                  ))}
                {!t.stops.some(
                  (s) =>
                    s.arrival >=
                    new Date()
                      .toLocaleString("sv-SE", { timeZone: t.zone })
                      .replace(" ", "T"),
                ) && <p>No upcoming scheduled stops.</p>}
                <h3>Recent expenses</h3>
                <ExpenseList
                  all={sorted.slice(0, 3)}
                  {...{ t, actor, admin, locked, expense, edit, open }}
                />
                <h3>Activity history</h3>
                {t.activity.map((a) => (
                  <p key={a.id}>
                    {a.action} · {who(a.actor)} ·{" "}
                    {new Date(a.at).toLocaleString(undefined, {
                      timeZone: t!.zone,
                    })}
                  </p>
                ))}
              </>
            )}
            {section === "Itinerary" && (
              <Route
                {...{ t, actor, edit, open }}
                expense={(stop, title) => expense(undefined, { stop, title })}
              />
            )}
            {section === "Members" && (
              <>
                <div className="title">
                  <h2>Group members</h2>
                  {admin && !locked && (
                    <button onClick={() => manage()}>Add member</button>
                  )}
                </div>
                {[false, true].map((inactive) => (
                  <section key={String(inactive)}>
                    <h3>{inactive ? "Inactive" : "Active"} members</h3>
                    {t.members
                      .filter((m) => !!(m.left && m.left < now()) === inactive)
                      .map((m) => (
                        <article key={m.id}>
                          <div className="row">
                            <b className="person-name">
                              <span
                                aria-hidden="true"
                                className="person-initial"
                              >
                                {m.name.trim().slice(0, 1)}
                              </span>
                              {m.name}
                              {m.id === actor ? " · You" : ""}
                            </b>
                            <span>
                              {m.role} ·{" "}
                              {cash(
                                rows.find((r) => r.id === m.id)?.outstanding ??
                                  0,
                              )}{" "}
                              net
                            </span>
                          </div>
                          <small>
                            Joined{" "}
                            {new Date(m.joined).toLocaleString(undefined, {
                              timeZone: t!.zone,
                            })}
                            {m.left
                              ? (inactive ? " · Left " : " · Leaves ") +
                                new Date(m.left).toLocaleString(undefined, {
                                  timeZone: t!.zone,
                                })
                              : ""}
                          </small>
                          {admin && !locked && (
                            <div className="actions">
                              {m.id !== t.admin && (
                                <button
                                  onClick={() =>
                                    open(
                                      "Change member role?",
                                      <button
                                        onClick={() =>
                                          edit(
                                            "Changed member role",
                                            (d) => {
                                              const p = d.members.find(
                                                (x) => x.id === m.id,
                                              )!;
                                              p.role =
                                                p.role === "admin"
                                                  ? "member"
                                                  : "admin";
                                            },
                                            true,
                                          )
                                        }
                                      >
                                        Confirm role change
                                      </button>,
                                    )
                                  }
                                >
                                  {m.role === "admin"
                                    ? "Make member"
                                    : "Make admin"}
                                </button>
                              )}
                              <button onClick={() => manage(m)}>
                                Edit participation dates
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                  </section>
                ))}
                <Invite trip={t} />
                {t.currency === "INR" &&
                  actor &&
                  (upi.values ? (
                    <UpiForm
                      key={actor + (upi.values[actor] || "")}
                      value={upi.values[actor] || ""}
                      save={(value) =>
                        upi.save(actor, upi.values?.[actor] || "", value)
                      }
                    />
                  ) : (
                    <small role="status">
                      {upi.problem || "Loading payment details…"}
                    </small>
                  ))}
                {participationCard()}
                {!connected && (
                  <details>
                    <summary>Demo expense-date simulator</summary>
                    <label>
                      Default date for new expenses · {t.zone}
                      <input
                        type="datetime-local"
                        value={simDate}
                        onChange={(e) => {
                          simulateDate(e.target.value);
                          sessionStorage.setItem("sim." + t.id, e.target.value);
                        }}
                      />
                    </label>
                    <button
                      onClick={() => {
                        simulateDate("");
                        sessionStorage.removeItem("sim." + t.id);
                      }}
                    >
                      Use current time
                    </button>
                  </details>
                )}
                <details>
                  <summary>Participation timeline</summary>
                  {t.members
                    .flatMap((m) => [
                      { at: m.joined, text: m.name + " joined" },
                      ...(m.left
                        ? [{ at: m.left, text: m.name + " left" }]
                        : []),
                    ])
                    .sort((a, b) => a.at.localeCompare(b.at))
                    .map((v, i) => (
                      <p key={i}>
                        {zonedLocal(v.at, t.zone).replace("T", " ")} · {v.text}
                      </p>
                    ))}
                </details>
                <Timeline t={t} />
              </>
            )}
            {section === "Expenses" && (
              <>
                <div className="title">
                  <h2>Expenses</h2>
                  {admin && t.demo && !locked && t.members.length === 4 && (
                    <button
                      onClick={() =>
                        edit("Added multi-payer example", (d) =>
                          addSharedBill(d, actor),
                        )
                      }
                    >
                      Add ₹1,000 example
                    </button>
                  )}
                  {!locked && (
                    <button className="primary" onClick={() => expense()}>
                      Add expense
                    </button>
                  )}
                </div>
                <div className="filters">
                  <input
                    aria-label="Search expenses"
                    placeholder="Search expenses"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <select
                    aria-label="Category filter"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {cats.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Payer filter"
                    value={payer}
                    onChange={(e) => setPayer(e.target.value)}
                  >
                    <option value="">All payers</option>
                    {t.members.map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Participant filter"
                    value={person}
                    onChange={(e) => choosePerson(e.target.value)}
                  >
                    <option value="">All participants</option>
                    {t.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Cost type filter"
                    value={kind}
                    onChange={(e) => chooseKind(e.target.value)}
                  >
                    <option value="">All cost types</option>
                    <option>regular</option>
                    <option>fixed</option>
                  </select>
                  <input
                    aria-label="Filter by trip-local date"
                    type="date"
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                  />
                  <button onClick={() => sort(!ascending)}>
                    {ascending ? "Oldest first" : "Newest first"}
                  </button>
                </div>
                <ExpenseList
                  {...{ t, actor, admin, locked, expense, edit, open }}
                  all={(ascending ? [...sorted].reverse() : sorted).filter(
                    (e) =>
                      e.title.toLowerCase().includes(query.toLowerCase()) &&
                      (!category || e.category === category) &&
                      (!person || e.participants.includes(person)) &&
                      (!kind || e.kind === kind) &&
                      (!payer ||
                        e.payments.some((p) => p.memberId === payer)) &&
                      (!day || zonedLocal(e.at, t.zone).startsWith(day)),
                  )}
                />
              </>
            )}
            {section === "Balances" && (
              <>
                <h2>Live balances</h2>
                <div className="scroll" role="region" aria-label="Live balances" tabIndex={0}>
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Member",
                          "Paid",
                          "Consumed",
                          "Original net",
                          "Owes",
                          "Receivable",
                          "Status",
                        ].map((s) => (
                          <th key={s} scope="col">
                            {s}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id}>
                          <th scope="row">{r.name}</th>
                          {[
                            r.paid,
                            r.used,
                            r.net,
                            Math.max(0, -r.outstanding),
                            Math.max(0, r.outstanding),
                          ].map((v, i) => (
                            <td key={i}>{cash(v)}</td>
                          ))}
                          <td>{r.outstanding ? "Outstanding" : "Settled"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {section === "Simulator" && (
              <Simulator key={t.id + ":" + t.revision} t={t} actor={actor} />
            )}
            {section === "Analytics" && <Analytics t={t} />}
            {section === "Settlement" && (
              <Settlement {...{ t, actor, admin, edit, open, run, tell }} />
            )}
            {section === "Settings" && (
              <Settings {...{ t, admin, locked, basics, edit, open }} />
            )}
          </>
        ) : (
          <>
            <h1>Trip unavailable</h1>
            <button onClick={() => nav("/trips")}>My trips</button>
          </>
        )}
        {modal && (
          <Dialog
            title={modal.title}
            close={() => {
              setModal(null);
              fail("");
            }}
          >
            {problem && <p role="alert">{problem}</p>}
            {modal.body}
          </Dialog>
        )}
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </main>
    </div>
  );
}
