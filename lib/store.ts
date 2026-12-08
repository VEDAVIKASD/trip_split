import { create } from "zustand";
import { Trip } from "./domain";
import { repo } from "./repository";
export const useTrips = create<{
  trips: Trip[];
  ready: boolean;
  error: string;
  refresh: () => Promise<void>;
}>((set) => ({
  trips: [],
  ready: false,
  error: "",
  refresh: async () => {
    try {
      const { trips, errors } = await repo.list();
      set({
        trips,
        ready: true,
        error: errors
          ? "Some saved trips could not be read. Their data has been preserved."
          : "",
      });
    } catch (e) {
      set({
        ready: true,
        error: e instanceof Error ? e.message : "Unable to load trips.",
      });
    }
  },
}));
