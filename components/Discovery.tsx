import { useState } from "react";
import { Trip, uid } from "../lib/domain";
import type { Actions } from "./Route";
import { Form } from "./common";
export const placeCategories = [
  "Local food",
  "Restaurant",
  "Accommodation",
  "Attraction",
  "Activity",
  "Transport",
];
export default function Discovery({
  t,
  edit,
  open,
  locked,
  expense,
}: {
  t: Trip;
  edit: Actions["edit"];
  open: Actions["open"];
  locked: boolean;
  expense: (stop: string, title: string) => void;
}) {
  const [stop, pick] = useState(t.stops[0].id),
    s = t.stops.find((x) => x.id === stop) ?? t.stops[0],
    presets: Record<string, string[]> = {
      Jaipur: ["Hawa Mahal", "Johari Bazaar"],
      Ajmer: ["Ana Sagar Lake"],
      Pushkar: ["Pushkar Lake"],
      Udaipur: ["City Palace", "Lake Pichola"],
      Delhi: ["India Gate"],
    };
  function place(name = "", category = "Local food") {
    open(
      name ? "Save suggested place" : "Save a place",
      <Form
        fields={[
          { key: "name", label: "Place name", value: name },
          {
            key: "category",
            label: "Place category",
            options: placeCategories,
            value: category,
          },
          { key: "note", label: "Notes", optional: true },
        ]}
        onSave={(v) =>
          edit("Saved place at " + s.name, (d) => {
            const item = d.stops.find((x) => x.id === s.id)!;
            (item.places ??= []).push({
              id: uid(),
              name: v.name.trim(),
              category: v.category,
              note: v.note,
            });
          })
        }
      />,
    );
  }
  return (
    <section>
      <h3>Places along the route</h3>
      <label>
        Choose destination
        <select value={s.id} onChange={(e) => pick(e.target.value)}>
          {t.stops.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      {!locked && <button onClick={() => place()}>Save a place</button>}
      {t.demo && presets[s.name] && (
        <p>
          Curated demo suggestions ·{" "}
          {presets[s.name].map((n) => (
            <button
              key={n}
              disabled={locked || s.places?.some((x) => x.name === n)}
              onClick={() => place(n, "Attraction")}
            >
              {n}
            </button>
          ))}
        </p>
      )}
      {s.places?.map((p) => (
        <article key={p.id}>
          <b>{p.name}</b>
          <p>
            {p.category} · {p.note}
          </p>
          {!locked && (
            <button onClick={() => expense(s.id, p.name)}>
              Add associated expense
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
