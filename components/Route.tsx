import { applyPlace, stopPlace } from "./common";
import Discovery from "./Discovery";
import { useEffect, useRef, useState } from "react";
import { DndContext, useDraggable, useDroppable } from "@dnd-kit/core";
import {
  GripVertical,
  Car,
  TrainFront,
  Plane,
  Bus,
  Bike,
  Footprints,
  Route as Road,
} from "lucide-react";
import {
  Trip,
  Stop,
  blankStop,
  reconcile,
  modes,
  check,
  units,
  decimal,
  money,
} from "../lib/domain";
import { Form, Field } from "./common";
import TravelModes, { transportIcons } from "./TravelModes";
export type Actions = {
  t: Trip;
  actor: string;
  edit: (msg: string, fn: (t: Trip) => void) => Promise<void>;
  open: (title: string, body: React.ReactNode) => void;
};
function PinMap({
  t,
  selected,
  select,
}: {
  t: Trip;
  selected: string;
  select: (s: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null),
    [failed, fail] = useState(false);
  useEffect(() => {
    let canceled = false,
      map: import("leaflet").Map | undefined;
    import("leaflet")
      .then((L) => {
        if (canceled || !el.current) return;
        map = L.map(el.current, { scrollWheelZoom: false });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        })
          .on("tileerror", () => fail(true))
          .addTo(map);
        const lineStyles: Record<string, [string, string | undefined]> = {
          "Car or cab": ["#a9461b", undefined],
          Train: ["#384981", "9 4"],
          Flight: ["#60447d", "11 7"],
          Walking: ["#397357", "2 7"],
          Bus: ["#b17123", "7 5"],
          "Bike or two-wheeler": ["#75472f", "12 3 2 3"],
        };
        const points: import("leaflet").LatLngTuple[] = [];
        const markers: import("leaflet").Marker[] = [];
        t.stops.forEach((s, i) => {
          if (s.lat === null || s.lng === null) return;
          const p: import("leaflet").LatLngTuple = [s.lat, s.lng];
          points.push(p);
          const marker = L.marker(p, {
            title: s.name,
            icon: L.divIcon({
              className: "pin",
              html: String(i + 1),
              iconSize: [32, 32],
            }),
          }).addTo(map!);
          markers.push(marker);
          const title = document.createElement("span");
          title.textContent = s.name;
          marker
            .bindPopup(title, { autoPan: false })
            .on("click", () => select(s.id));
          if (s.id === selected) marker.openPopup();
          const prev = t.stops[i - 1];
          if (prev && prev.lat !== null && prev.lng !== null) {
            const [color, dashArray] = lineStyles[t.legs[i - 1]?.mode] ?? [
              "#777",
              "4 6",
            ];
            L.polyline([[prev.lat, prev.lng], p], {
              color,
              dashArray,
            }).addTo(map!);
          }
        });
        if (points.length)
          map.fitBounds(L.latLngBounds(points), {
            padding: [25, 25],
            maxZoom: 11,
          });
        else map.setView([22, 79], 4);
        // Keep nearby numbered pins individually selectable at overview zoom.
        const leafletMap = map;
        function arrangePins() {
          const occupied: { x: number; y: number }[] = [];
          for (const marker of markers) {
            const element = marker.getElement();
            if (!element) continue;
            const point = leafletMap.latLngToLayerPoint(marker.getLatLng());
            let y = point.y;
            while (
              occupied.some(
                (p) => Math.abs(p.x - point.x) < 34 && Math.abs(p.y - y) < 34,
              )
            )
              y -= 34;
            occupied.push({ x: point.x, y });
            element.style.marginTop = y - point.y - 16 + "px";
          }
        }
        arrangePins();
        map.on("zoomend", arrangePins);
      })
      .catch(() => fail(true));
    return () => {
      canceled = true;
      map?.remove();
    };
  }, [t.stops, selected, select]);
  return (
    <>
      <div className="map" ref={el} />
      <small>
        Approximate straight-line connections · Manual stop coordinates
        {failed ? " · Map tiles unavailable" : ""}
      </small>
      {failed && (
        <div className="schematic">
          {t.stops.map((s) => s.name).join(" → ")}
        </div>
      )}
    </>
  );
}
function Drag({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const d = useDraggable({ id, disabled }),
    target = useDroppable({ id, disabled });
  return (
    <article
      ref={target.setNodeRef}
      style={{
        opacity: d.isDragging ? 0.5 : 1,
        outline: target.isOver ? "2px solid #58876b" : "",
      }}
    >
      {!disabled && (
        <button
          className="handle"
          aria-label="Drag stop"
          ref={d.setNodeRef}
          {...d.listeners}
          {...d.attributes}
        >
          <GripVertical size={16} />
        </button>
      )}
      {children}
    </article>
  );
}
export default function Route({
  t,
  actor,
  open,
  edit,
  expense,
}: Actions & { expense: (stop: string, title: string) => void }) {
  const [selected, select] = useState(""),
    [pane, setPane] = useState("timeline"),
    locked =
      t.status === "completed" ||
      (t.members.find((m) => m.id === actor)?.left ?? "9999") <
        new Date().toISOString();
  function form(index: number, s?: Stop) {
    const def = s ?? blankStop("");
    const fields: Field[] = [
      {
        key: "name",
        label: "Location name",
        type: "location",
        place: stopPlace(def),
      },
      ...(!s
        ? [
            {
              key: "before",
              label: t.stops[index - 1].name + " → New stop",
              travel: true,
              options: [...modes],
            },
            {
              key: "after",
              label: "New stop → " + t.stops[index].name,
              travel: true,
              options: [...modes],
            },
          ]
        : []),
      ...["arrival", "departure"].map((key) => ({
        key,
        label: key + " · trip local",
        type: "datetime-local",
        optional: true,
      })),
      ...["stay", "activities", "notes"].map((key, i) => ({
        key,
        label: ["Accommodation", "Activities", "Notes"][i],
        optional: true,
      })),
    ];
    open(
      s ? "Edit stop" : "Add stop",
      <Form
        fields={fields.map((f) => ({
          ...f,
          value: String(def[f.key as keyof Stop] ?? f.options?.[0] ?? ""),
        }))}
        onSave={(v) =>
          edit(s ? "Edited stop" : "Added stop", (d) => {
            check(
              !v.arrival || !v.departure || v.departure >= v.arrival,
              "Departure precedes arrival",
            );
            const item = {
              ...def,
              arrival: v.arrival,
              departure: v.departure,
              stay: v.stay,
              activities: v.activities,
              notes: v.notes,
            };
            applyPlace(item, v.name, v.namePlace);
            d.stops.splice(index, s ? 1 : 0, item);
            reconcile(d);
            if (!s) {
              d.legs[index - 1].mode = v.before as (typeof modes)[number];
              d.legs[index].mode = v.after as (typeof modes)[number];
            }
          })
        }
      />,
    );
  }
  function move(a: number, b: number) {
    if (
      a === b ||
      a <= 0 ||
      b <= 0 ||
      a >= t.stops.length - 1 ||
      b >= t.stops.length - 1
    )
      return;
    void edit("Reordered route", (d) => {
      d.stops.splice(b, 0, d.stops.splice(a, 1)[0]);
      reconcile(d);
    });
  }
  return (
    <>
      <div className="title">
        <h2>Itinerary</h2>
        {!locked && (
          <button className="primary" onClick={() => form(t.stops.length - 1)}>
            Add stop
          </button>
        )}
      </div>
      <div className="seg mobile-map-toggle">
        <button
          aria-pressed={pane === "timeline"}
          onClick={() => setPane("timeline")}
        >
          Timeline
        </button>
        <button aria-pressed={pane === "map"} onClick={() => setPane("map")}>
          Map
        </button>
      </div>
      <div className="route-grid" data-pane={pane}>
        <div className="route-map">
          <PinMap key={pane} t={t} selected={selected} select={select} />
          {selected && (
            <article>
              <b>{t.stops.find((s) => s.id === selected)?.name}</b>
              <p>{t.stops.find((s) => s.id === selected)?.notes}</p>
              <button
                onClick={() => {
                  setPane("timeline");
                  requestAnimationFrame(() =>
                    document
                      .getElementById("stop-" + selected)
                      ?.scrollIntoView({ block: "center" }),
                  );
                }}
              >
                Show in timeline
              </button>
            </article>
          )}
        </div>
        <div className="route-timeline">
          <DndContext
            onDragEnd={(ev) =>
              move(
                t.stops.findIndex((s) => s.id === ev.active.id),
                t.stops.findIndex((s) => s.id === ev.over?.id),
              )
            }
          >
            {t.stops.map((s, i) => (
              <div
                id={"stop-" + s.id}
                key={s.id}
                data-active={selected === s.id}
              >
                <Drag
                  id={s.id}
                  disabled={locked || !i || i === t.stops.length - 1}
                >
                  <button className="link" onClick={() => select(s.id)}>
                    {i + 1}. {s.name}
                  </button>
                  <p>
                    {[
                      s.arrival?.replace("T", " "),
                      s.departure && "until " + s.departure.replace("T", " "),
                      s.arrival &&
                        s.departure &&
                        (Date.parse(s.departure + "Z") -
                          Date.parse(s.arrival + "Z")) /
                          3600000 +
                          " h stay",
                      s.address,
                      s.stay,
                      s.activities,
                      s.notes,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {!locked && (
                    <div className="actions">
                      <button onClick={() => form(i, s)}>Edit stop</button>
                      {i > 0 && i < t.stops.length - 1 && (
                        <>
                          <button
                            disabled={i === 1}
                            onClick={() => move(i, i - 1)}
                          >
                            Move up
                          </button>
                          <button
                            disabled={i === t.stops.length - 2}
                            onClick={() => move(i, i + 1)}
                          >
                            Move down
                          </button>
                          <button
                            onClick={() =>
                              open(
                                "Remove " + s.name + "?",
                                <button
                                  onClick={() =>
                                    edit("Removed stop", (d) => {
                                      d.stops.splice(i, 1);
                                      d.expenses.forEach((e) => {
                                        if (e.stop === s.id) e.stop = "";
                                      });
                                      reconcile(d);
                                    })
                                  }
                                >
                                  Confirm removal
                                </button>,
                              )
                            }
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </Drag>
                {t.legs[i] && (
                  <div className="leg">
                    <strong>
                      {s.name} → {t.stops[i + 1].name}
                    </strong>
                    {!locked && (
                      <TravelModes
                        label={
                          "Travel mode: " +
                          s.name +
                          " to " +
                          t.stops[i + 1].name
                        }
                        value={t.legs[i].mode}
                        change={(mode) => {
                          const expected = t.legs[i];
                          void edit("Changed travel mode", (d) => {
                            const leg = d.legs.find(
                              (x) =>
                                x.id === expected.id &&
                                x.from === expected.from &&
                                x.to === expected.to,
                            );
                            check(
                              leg,
                              "This journey changed. Reopen the itinerary.",
                            );
                            leg.mode = mode;
                          });
                        }}
                      />
                    )}
                    <b>
                      {(() => {
                        const Icon = transportIcons[t.legs[i].mode];
                        return <Icon size={15} />;
                      })()}{" "}
                      {t.legs[i].mode}
                    </b>
                    {!locked && (
                      <>
                        <button
                          onClick={() => {
                            const l = t.legs[i];
                            open(
                              "Configure journey",
                              <Form
                                fields={[
                                  {
                                    key: "mode",
                                    label: "Travel mode",
                                    travel: true,
                                    options: [...modes],
                                    value: l.mode,
                                  },
                                  ...["departure", "arrival"].map((key) => ({
                                    key,
                                    label: key + " · " + t.zone,
                                    type: "datetime-local",
                                    optional: true,
                                    value:
                                      l[key as "departure" | "arrival"] ?? "",
                                  })),
                                  {
                                    key: "booking",
                                    label: "Booking details",
                                    optional: true,
                                    value: l.booking ?? "",
                                  },
                                  {
                                    key: "cost",
                                    label:
                                      "Estimated cost (" + t.currency + ")",
                                    optional: true,
                                    value:
                                      l.estimatedCost == null
                                        ? ""
                                        : decimal(l.estimatedCost, t.currency),
                                  },
                                  ...["km", "minutes", "notes"].map(
                                    (key, j) => ({
                                      key,
                                      label: [
                                        "Estimated km",
                                        "Estimated minutes",
                                        "Notes",
                                      ][j],
                                      optional: true,
                                      value: String(
                                        l[key as "km" | "minutes" | "notes"] ??
                                          "",
                                      ),
                                    }),
                                  ),
                                ]}
                                onSave={(v) =>
                                  edit("Changed journey", (d) => {
                                    check(
                                      !v.departure ||
                                        !v.arrival ||
                                        v.arrival >= v.departure,
                                      "Journey arrival precedes departure",
                                    );
                                    const leg = d.legs.find(
                                      (x) =>
                                        x.id === l.id &&
                                        x.from === l.from &&
                                        x.to === l.to,
                                    );
                                    check(
                                      leg,
                                      "This journey changed. Reopen the itinerary.",
                                    );
                                    Object.assign(leg, {
                                      departure: v.departure,
                                      arrival: v.arrival,
                                      booking: v.booking,
                                      estimatedCost: v.cost
                                        ? units(v.cost, t.currency, true)
                                        : null,
                                      mode: v.mode,
                                      notes: v.notes,
                                      km: v.km ? Number(v.km) : null,
                                      minutes: v.minutes
                                        ? Number(v.minutes)
                                        : null,
                                    });
                                  })
                                }
                              />,
                            );
                          }}
                        >
                          Configure
                        </button>
                        <button onClick={() => form(i + 1)}>
                          Insert stop here
                        </button>
                      </>
                    )}
                    {[
                      t.legs[i].km !== null && t.legs[i].km + " km",
                      t.legs[i].minutes !== null && t.legs[i].minutes + " min",
                      t.legs[i].departure,
                      t.legs[i].arrival,
                      t.legs[i].booking,
                      t.legs[i].estimatedCost != null &&
                        "Estimate " +
                          money(t.legs[i].estimatedCost!, t.currency),
                      t.legs[i].notes,
                      s.departure &&
                        t.stops[i + 1]?.arrival &&
                        s.departure > t.stops[i + 1].arrival &&
                        "Schedule conflict: next arrival precedes departure",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                )}
              </div>
            ))}
          </DndContext>
        </div>
      </div>
      <Discovery {...{ t, edit, open, locked, expense }} />
      <h3>Chronological itinerary</h3>
      {[...t.stops]
        .filter((s) => s.arrival)
        .sort((a, b) => a.arrival.localeCompare(b.arrival))
        .map((s) => (
          <p key={s.id}>
            {s.arrival.replace("T", " ")} · {s.name}
          </p>
        ))}
      {!t.stops.some((s) => s.arrival) && (
        <p>Add arrival times to build the schedule.</p>
      )}
    </>
  );
}
