import { SkipLink } from "../common";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ArrowDown, Compass } from "lucide-react";
import { allocate, money, settlement } from "../../lib/domain";
import { contributed, primaryPlan } from "../../lib/contributions";
import Scene from "./Scene";
import DebtDiagram from "./DebtDiagram";
const names = ["Aman", "Riya", "Karan", "Neha"];
const panels = [
  ["The departure", "Planned together.", "Settled in seconds."],
  ["The itinerary", "Every stop.", "One shared plan."],
  ["The crew", "Plans change.", "Stay connected."],
  ["The ledger", "Split the experience.", "Keep the friendship."],
  ["The arrival", "Good trips deserve", "good endings."],
];
export default function Landing({
  launch,
  create,
  trips,
  walk,
}: {
  launch: () => void;
  create: () => void;
  trips: () => void;
  walk: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null),
    [step, set] = useState(0),
    [loader, load] = useState(0),
    [inserted, insert] = useState(false),
    [paid, pay] = useState(700),
    [hub, hubView] = useState(false),
    [circle, circular] = useState(false),
    reduced = useReducedMotion();
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (t: number) => {
      const n = Math.min(100, Math.round((t - start) / 3));
      load(n);
      if (n < 100) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (reduced) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wrap.current,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.4,
          onUpdate: (self) => set(Math.min(4, Math.floor(self.progress * 5))),
        },
      });
      tl.set(".plane,.bus", { opacity: 0 })
        .to(".train", { x: 85, duration: 2 })
        .to(".train", { opacity: 0, duration: 0.3 })
        .fromTo(
          ".plane",
          { x: -100, y: 36, opacity: 0 },
          { x: 100, y: -42, opacity: 1, duration: 2 },
        )
        .to(".plane", { opacity: 0, duration: 0.3 })
        .fromTo(
          ".bus",
          { x: -100, opacity: 0 },
          { x: 95, opacity: 1, duration: 2 },
        )
        .to(".bus", { x: 125, duration: 1 });
      tl.to(".ticket", { y: 65, scale: 0.65, opacity: 0, duration: 0.85 }, 0.2)
        .to(
          ".thread",
          { scaleY: 1.5, opacity: 0, transformOrigin: "top", duration: 0.85 },
          0.2,
        )
        .fromTo(
          ".skyroute",
          { strokeDashoffset: 550 },
          { strokeDashoffset: 0, opacity: 1, duration: 2 },
          2.3,
        )
        .to(".skyroute", { opacity: 0, duration: 0.7 }, 4.6);
    }, wrap);
    return () => ctx.revert();
  }, [reduced]);
  function jump(i: number) {
    if (reduced) {
      set(i);
      wrap.current?.scrollIntoView({ block: "start" });
      return;
    }
    if (!wrap.current) return;
    const h = wrap.current.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: wrap.current.offsetTop + h * (i === 4 ? 1 : (i + 0.2) / 5),
      behavior: "smooth",
    });
  }
  const shares = allocate(100000, names),
    payments = [
      { memberId: names[0], amountMinor: paid * 100 },
      { memberId: names[1], amountMinor: (1000 - paid) * 100 },
    ].filter((p) => p.amountMinor),
    rows = names.map((id) => ({
      id,
      outstanding: contributed(payments, id) - shares[id],
    })),
    preview = hub ? primaryPlan(payments, shares) : settlement(rows).plan;
  const debts = [
      ["A", "B", 500],
      ["B", "C", circle ? 500 : 300],
      ["C", "A", circle ? 500 : 100],
    ] as const,
    cycle = settlement(
      ["A", "B", "C"].map((id) => ({
        id,
        outstanding: debts.reduce(
          (s, [from, to, n]) => s + (to === id ? n : from === id ? -n : 0),
          0,
        ),
      })),
    ).plan;
  return (
    <main className="landing" id="main-content" tabIndex={-1}>
      <SkipLink />
      {loader < 100 && !reduced && (
        <button className="loader" onClick={() => load(100)}>
          <b>TripSplit</b>
          <i />
          <span>{String(loader).padStart(2, "0")}%</span>
        </button>
      )}
      <div ref={wrap} className="story">
        <div className="story-sticky" ref={stage}>
          <header className="landnav">
            <button className="logotype" onClick={() => jump(0)}>
              <Compass />
              TripSplit
            </button>
            <div>
              <button onClick={() => jump(1)}>How it works</button>
              <button
                onClick={() => document.getElementById("lab")?.scrollIntoView()}
              >
                Explore features
              </button>
            </div>
            <div>
              <button onClick={trips}>My trips</button>
              <button className="orange" onClick={create}>
                Start planning <ArrowUpRight size={15} />
              </button>
            </div>
          </header>
          <div className="upper">
            <div className="hero-copy">
              <small className="mono">
                <i /> GROUP TRAVEL PLANNER
              </small>
              <motion.h1
                key={step}
                initial={reduced ? false : { opacity: 0.4, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {panels[step][1]}
                <br />
                <em>{panels[step][2]}</em>
              </motion.h1>
              <p>
                {
                  [
                    "From the first group chat to the final payment. Plan every stop, share every expense and travel without the spreadsheet chaos.",
                    "Insert destinations, set arrival times and choose how the group travels between stops.",
                    "Invite your crew. Participation dates keep earlier expenses with the people who were there.",
                    "Two people can cover one bill. Track what each person paid and what each person consumed.",
                    "Review the group ledger and record each reimbursement as it happens.",
                  ][step]
                }
              </p>
              <div className="actions">
                <button className="orange" onClick={launch}>
                  Launch Demo Trip <ArrowUpRight size={16} />
                </button>
                <button onClick={create}>Create New Trip</button>
              </div>
            </div>
            <div className="artstage">
              <div className="thread" />
              <div className="ticket">
                <span className="mono">GROUP CHAT</span>
                <b>Rajasthan ’26</b>
                <small>4 travellers joined</small>
                <div className="stack">
                  {names.map((n) => (
                    <i key={n}>{n[0]}</i>
                  ))}
                </div>
              </div>
              <Scene step={step} />
            </div>
          </div>
          <div className="lower">
            <div className="journey-nav">
              <small className="mono">THE GROUP JOURNEY</small>
              <span>0{step + 1} / 05</span>
            </div>
            <div className="chapters">
              {panels.map(([label], i) => (
                <button
                  key={label}
                  aria-current={i === step ? "step" : undefined}
                  onClick={() => jump(i)}
                >
                  <small>0{i + 1}</small>
                  {label}
                </button>
              ))}
            </div>
            <motion.div
              className="story-detail"
              key={step}
              initial={reduced ? false : { x: 55, opacity: 0.5 }}
              animate={{ x: 0, opacity: 1 }}
            >
              {step === 0 ? (
                <>
                  <span>
                    {reduced ? (
                      "Choose a chapter"
                    ) : (
                      <>
                        <ArrowDown size={16} /> Scroll to travel
                      </>
                    )}
                  </span>
                  <b>
                    Delhi <i>→</i> Rajasthan
                  </b>
                </>
              ) : step === 1 ? (
                <>
                  <span>
                    Delhi → Jaipur → {inserted ? "Ajmer → " : ""}Pushkar →
                    Udaipur
                  </span>
                  <button onClick={() => insert(!inserted)}>
                    {inserted ? "Remove Ajmer" : "Insert Ajmer"}
                  </button>
                </>
              ) : step === 2 ? (
                <>
                  <span>Day 1 · Aman, Riya, Karan</span>
                  <b>Day 4 · Neha joins</b>
                </>
              ) : step === 3 ? (
                <>
                  <span>₹1,000 bill · 4 travellers</span>
                  <b>{money(shares.Aman, "INR")} each</b>
                </>
              ) : (
                <>
                  <span>Got a group trip to plan?</span>
                  <button onClick={create}>Start planning free ↗</button>
                </>
              )}
            </motion.div>
          </div>
        </div>
      </div>
      <section className="lab" id="lab">
        <div>
          <small className="mono">EXPENSE CALCULATOR</small>
          <h2>
            One bill.
            <br />
            Four travellers.
          </h2>
          <p>
            Adjust who paid for the ₹1,000 bill. Everyone shares the cost
            equally.
          </p>
          <label>
            Aman paid ₹{paid}
            <input
              type="range"
              min="0"
              max="1000"
              value={paid}
              onChange={(e) => pay(+e.target.value)}
            />
          </label>
          <p>Riya paid ₹{1000 - paid}</p>
        </div>
        <article>
          <div className="row">
            <b>Traveller</b>
            <b>Net balance</b>
          </div>
          {rows.map((r) => (
            <div className="row" key={r.id}>
              {r.id}
              <b>{money(r.outstanding, "INR")}</b>
            </div>
          ))}
          <div className="seg">
            <button aria-pressed={!hub} onClick={() => hubView(false)}>
              Direct settlement
            </button>
            <button aria-pressed={hub} onClick={() => hubView(true)}>
              Primary payer
            </button>
          </div>
          {preview.map((p) => (
            <p key={p.from + p.to}>
              {p.from} → {p.to} · {money(p.amount, "INR")}
            </p>
          ))}
        </article>
      </section>
      <section className="lab">
        <div>
          <small className="mono">SETTLEMENT LAB</small>
          <h2>Close the circle.</h2>
          <button onClick={() => circular(!circle)}>
            {circle ? "Try unequal debts" : "Try balanced circular debt"}
          </button>
        </div>
        <article>
          <DebtDiagram edges={cycle} />
          {debts.map(([a, b, n]) => (
            <p key={a}>
              {a} → {b} · ₹{n}
            </p>
          ))}
          <hr />
          <b>{cycle.length} transfers after simplification</b>
          {cycle.map((p) => (
            <p key={p.to}>
              {p.from} → {p.to} · ₹{p.amount}
            </p>
          ))}
        </article>
      </section>
      <footer>
        <h2>Got a group trip to plan?</h2>
        <div className="actions">
          <button className="orange" onClick={create}>
            Start planning free
          </button>
          <button onClick={launch}>Explore the demo</button>
          <button onClick={walk}>Walk through the scenario</button>
        </div>
      </footer>
    </main>
  );
}
