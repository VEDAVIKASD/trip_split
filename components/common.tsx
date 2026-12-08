import LocationPicker, { type Place } from "./LocationPicker";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { useId, useLayoutEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import TravelModes from "./TravelModes";
export type Values = Record<string, string>;
export type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  travel?: boolean;
  value?: string;
  optional?: boolean;
  place?: Place;
};
export function Form({
  fields,
  onSave,
  submit = "Save changes",
}: {
  fields: Field[];
  onSave: (v: Values) => void;
  submit?: string;
}) {
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Values>({
    defaultValues: Object.fromEntries(
      fields.flatMap((f) => [
        [f.key, f.value ?? f.options?.[0] ?? ""],
        ...(f.place ? [[f.key + "Place", JSON.stringify(f.place)]] : []),
      ]),
    ),
  });
  return (
    <form
      onChange={(e) => {
        e.currentTarget.dataset.dirty = "true";
      }}
      onSubmit={handleSubmit(onSave)}
    >
      <div className="fields">
        {fields.map((f) =>
          f.type === "location" ? (
            <LocationPicker
              key={f.key}
              label={f.label}
              value={watch(f.key) ?? ""}
              initial={f.place}
              change={(name, place) => {
                setValue(f.key, name);
                setValue(f.key + "Place", place ? JSON.stringify(place) : "");
              }}
            />
          ) : f.travel ? (
            <fieldset key={f.key}>
              <legend>{f.label}</legend>
              <TravelModes
                label={f.label}
                value={watch(f.key)}
                change={(mode) => setValue(f.key, mode, { shouldDirty: true })}
              />
            </fieldset>
          ) : (
            <label key={f.key}>
              {f.label}
              {f.options ? (
                <select aria-label={f.label} {...register(f.key)}>
                  {f.options.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea {...register(f.key)} />
              ) : (
                <input
                  type={f.type ?? "text"}
                  required={!f.optional}
                  {...register(f.key)}
                />
              )}
            </label>
          ),
        )}
      </div>
      <button className="primary" disabled={isSubmitting}>
        {submit}
      </button>
    </form>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      const focusWasInside = dialog?.contains(document.activeElement);
      dialog?.close();
      if (
        focusWasInside &&
        trigger instanceof HTMLElement &&
        trigger.isConnected
      ) {
        trigger.focus();
      }
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={close}>
      <header>
        <h2 id={titleId}>{title}</h2>
        <button type="button" aria-label="Close dialog" onClick={close}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function SkipLink() {
  return (
    <a
      className="skip-link"
      href="#main-content"
      onClick={(event) => {
        const main = document.getElementById("main-content");
        if (main) {
          event.preventDefault();
          main.focus();
          main.scrollIntoView({ block: "start" });
        }
      }}
    >
      Skip to main content
    </a>
  );
}
export const local = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export const iso = (str: string) => new Date(str).toISOString();
export function download(name: string, data: string, type: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([data], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const csv = (rows: (string | number)[][]) =>
  rows
    .map((r) =>
      r
        .map(
          (x) =>
            '"' +
            String(x)
              .replace(/^[=+@\-\t\r]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");

export const zonedLocal = (v: string, zone: string) =>
  v ? formatInTimeZone(v, zone, "yyyy-MM-dd'T'HH:mm") : "";
export const zonedIso = (v: string, zone: string) =>
  fromZonedTime(v, zone).toISOString();

export function applyPlace(
  stop: import("../lib/domain").Stop,
  name: string,
  raw?: string,
) {
  const p: Place | undefined = raw ? JSON.parse(raw) : undefined;
  Object.assign(stop, {
    name: name.trim(),
    address: p?.address ?? "",
    lat: p?.lat ?? null,
    lng: p?.lng ?? null,
    place: p,
  });
}
export function stopPlace(s: import("../lib/domain").Stop): Place | undefined {
  return s.lat === null || s.lng === null
    ? undefined
    : (s.place ?? { name: s.name, address: s.address, lat: s.lat, lng: s.lng });
}
