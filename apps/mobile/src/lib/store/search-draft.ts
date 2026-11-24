import type { LabelledPoint, VehicleType } from '@tripmate/types';
import { create } from 'zustand';

interface SearchDraft {
  origin: LabelledPoint | null;
  destination: LabelledPoint | null;
  departAt: Date | null;
  seats: number;
  vehicleType: VehicleType | null;
  set: (patch: Partial<Omit<SearchDraft, 'set' | 'swap'>>) => void;
  swap: () => void;
}

/** The trip being searched for, shared by Home, the search composer and results. */
export const useSearchDraft = create<SearchDraft>((set) => ({
  origin: null,
  destination: null,
  departAt: null,
  seats: 1,
  vehicleType: null,
  set: (patch) => set(patch),
  swap: () => set((s) => ({ origin: s.destination, destination: s.origin })),
}));
