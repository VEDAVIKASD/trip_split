import type { ReactNode } from "react";
import type { Trip } from "../lib/domain";

export type EditTrip = (
  action: string,
  update: (draft: Trip) => void,
  adminOnly?: boolean,
  allowCompleted?: boolean,
) => Promise<void>;

export type OpenDialog = (title: string, content: ReactNode) => void;
