import { create } from 'zustand';

export type AppearanceMode = 'system' | 'light' | 'dark';

interface AppearanceState {
  mode: AppearanceMode;
  setMode: (mode: AppearanceMode) => void;
}

/** User's appearance override. "system" follows the OS setting. */
export const useAppearance = create<AppearanceState>((set) => ({
  mode: 'system',
  setMode: (mode) => set({ mode }),
}));
