import { useEffect, useId, useRef, useState } from "react";
export type Place = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  city?: string;
  state?: string;
  country?: string;
};
const base = process.env.NEXT_PUBLIC_PHOTON_URL || "https://photon.komoot.io";
const cache = new Map<string, Place[]>();
async function geocode(path: string, signal: AbortSignal): Promise<Place[]> {
  if (cache.has(path)) return cache.get(path)!;
  const response = await fetch(base.replace(/\/$/, "") + path, { signal });
  if (!response.ok) throw Error("Location search unavailable");
  const result = (await response.json()).features.map(
    ({
      geometry,
      properties: p,
    }: {
      geometry: { coordinates: number[] };
      properties: Record<string, string>;
    }) => ({
      name: p.name || p.city || p.street || "Map pin",
      address: [
        ...new Set(
          [p.name, p.street, p.city, p.state, p.country].filter(Boolean),
        ),
      ].join(", "),
      lat: geometry.coordinates[1],
      lng: geometry.coordinates[0],
      placeId: p.osm_id ? p.osm_type + ":" + p.osm_id : undefined,
      city: p.city,
      state: p.state,
      country: p.country,
    }),
  );
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  cache.set(path, result);
  return result;
}
export default function LocationPicker({
  label,
  value,
  initial,
  change,
}: {
  label: string;
  value: string;
  initial?: Place;
  change: (name: string, place?: Place) => void;
}) {
  const [chosen, pick] = useState(initial),
    [armed, arm] = useState(false),
    [results, setResults] = useState<Place[]>([]),
    [status, setStatus] = useState(""),
    [map, setMap] = useState(false),
    [pin, setPin] = useState<{ lat: number; lng: number } | null>(null),
    [index, focus] = useState(-1);
  const list = useId(),
    region = useRef<HTMLDivElement>(null),
    reverse = useRef<AbortController | null>(null);
  function select(p: Place) {
    pick(p);
    change(p.name, p);
    arm(false);
    setResults([]);
    setStatus("");
  }
  useEffect(() => {
    if (!armed || value.trim().length < 3) return;
    const c = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("Searching…");
      try {
        const rows = await geocode(
          "/api/?limit=6&q=" + encodeURIComponent(value.trim()),
          c.signal,
        );
        if (!c.signal.aborted) {
          setResults(rows);
          setStatus(rows.length ? "" : "No matching places");
        }
      } catch {
        if (!c.signal.aborted)
          setStatus(
            "Search unavailable. You can still place a pin or enter coordinates.",
          );
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [value, armed]);
  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    let canvas: import("leaflet").Map | undefined;
    import("leaflet")
      .then((L) => {
        if (cancelled || !region.current) return;
        const center: [number, number] = [
          chosen?.lat ?? 20.6,
          chosen?.lng ?? 78.9,
        ];
        canvas = L.map(region.current).setView(center, chosen ? 11 : 4);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap contributors",
        }).addTo(canvas);
        const marker = L.marker(center, {
          draggable: true,
          icon: L.divIcon({ className: "pin", html: "●", iconSize: [24, 24] }),
        }).addTo(canvas);
        setPin(marker.getLatLng());
        canvas.on("click", (e) => {
          marker.setLatLng(e.latlng);
          setPin(e.latlng);
        });
        marker.on("dragend", () => setPin(marker.getLatLng()));
        return undefined;
      })
      .catch(() => setStatus("Map unavailable. Enter coordinates below."));
    return () => {
      cancelled = true;
      canvas?.remove();
      reverse.current?.abort();
    };
  }, [map, chosen]);
  async function confirm() {
    if (
      !pin ||
      !Number.isFinite(pin.lat) ||
      !Number.isFinite(pin.lng) ||
      Math.abs(pin.lat) > 90 ||
      Math.abs(pin.lng) > 180
    )
      return;
    reverse.current?.abort();
    const c = new AbortController();
    reverse.current = c;
    const timer = setTimeout(() => c.abort(), 1600);
    let address = "";
    try {
      address =
        (
          await geocode(
            "/reverse?limit=1&lat=" + pin.lat + "&lon=" + pin.lng,
            c.signal,
          )
        )[0]?.address ?? "";
    } catch {
    } finally {
      clearTimeout(timer);
    }
    select({ ...pin, name: value.trim() || "Map pin", address });
    setMap(false);
  }
  return (
    <div className="place-picker">
      <label>
        {label}
        <input
          aria-label={label}
          role="combobox"
          aria-expanded={!!results.length}
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? list + index : undefined}
          value={value}
          required
          onChange={(e) => {
            pick(undefined);
            change(e.target.value);
            arm(true);
            focus(-1);
            setResults([]);
            setStatus("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && results.length) {
              e.stopPropagation();
              setResults([]);
              arm(false);
            }
            if (e.key === "ArrowDown" && results.length) {
              e.preventDefault();
              focus(Math.min(index + 1, results.length - 1));
            }
            if (e.key === "ArrowUp" && results.length) {
              e.preventDefault();
              focus(Math.max(index - 1, 0));
            }
            if (e.key === "Enter" && index >= 0 && results[index]) {
              e.preventDefault();
              select(results[index]);
              focus(-1);
            }
          }}
        />
      </label>
      {status && <small role="status">{status}</small>}
      {!!results.length && (
        <div role="listbox" id={list}>
          {results.map((p, i) => (
            <button
              type="button"
              key={i}
              id={list + i}
              role="option"
              aria-selected={index === i}
              onClick={() => select(p)}
            >
              {p.address || p.name}
            </button>
          ))}
        </div>
      )}
      {chosen && (
        <small>
          {chosen.address || chosen.name} · {chosen.lat.toFixed(4)},{" "}
          {chosen.lng.toFixed(4)}
        </small>
      )}
      <button type="button" onClick={() => setMap(!map)}>
        {map ? "Close map" : "Select on Map"}
      </button>
      {map && (
        <div>
          <div className="place-map" ref={region} />
          <small>
            Search above to move the map, or drag the pin. You can also enter
            coordinates.
          </small>
          {(["lat", "lng"] as const).map((key) => (
            <label key={key}>
              {key === "lat" ? "Latitude" : "Longitude"}
              <input
                type="number"
                step="any"
                value={pin?.[key] ?? ""}
                onChange={(e) =>
                  setPin({
                    ...(pin ?? { lat: 0, lng: 0 }),
                    [key]: e.target.value === "" ? NaN : Number(e.target.value),
                  })
                }
              />
            </label>
          ))}
          <button
            type="button"
            disabled={
              !pin || !(Math.abs(pin.lat) <= 90 && Math.abs(pin.lng) <= 180)
            }
            onClick={() => void confirm()}
          >
            Confirm location
          </button>
        </div>
      )}
    </div>
  );
}
