import {
  Bike,
  Bus,
  Car,
  Footprints,
  Plane,
  TrainFront,
  Route,
} from "lucide-react";
import { modes } from "../lib/domain";

export const transportIcons = {
  Unconfigured: Route,
  "Car or cab": Car,
  Bus,
  Train: TrainFront,
  Flight: Plane,
  "Bike or two-wheeler": Bike,
  Walking: Footprints,
};
type Mode = (typeof modes)[number];
export default function TravelModes({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: Mode) => void;
}) {
  return (
    <div role="group" aria-label={label} className="travel-options">
      {modes.slice(1).map((mode) => {
        const Icon = transportIcons[mode];
        const short =
          mode === "Car or cab"
            ? "Car"
            : mode === "Bike or two-wheeler"
              ? "Bike"
              : mode;
        return (
          <button
            key={mode}
            type="button"
            title={mode}
            aria-label={mode}
            aria-pressed={value === mode}
            onClick={() => change(mode)}
          >
            <Icon size={18} aria-hidden="true" />
            <small>{short}</small>
          </button>
        );
      })}
    </div>
  );
}
