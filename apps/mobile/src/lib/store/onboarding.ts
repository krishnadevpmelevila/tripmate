import type { Gender, RolePreference } from '@tripmate/types';
import { create } from 'zustand';

interface OnboardingDraft {
  firstName: string;
  lastName: string;
  gender: Gender;
  homeCitySlug: string | null;
  rolePreference: RolePreference;
  set: (patch: Partial<Omit<OnboardingDraft, 'set'>>) => void;
}

/** Profile details collected across onboarding steps and submitted together at the end. */
export const useOnboarding = create<OnboardingDraft>((set) => ({
  firstName: '',
  lastName: '',
  gender: 'UNDISCLOSED',
  homeCitySlug: null,
  rolePreference: 'PASSENGER',
  set: (patch) => set(patch),
}));
