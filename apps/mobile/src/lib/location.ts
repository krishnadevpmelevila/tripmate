import * as Location from 'expo-location';
import { create } from 'zustand';

interface LocationPermissionState {
  /** Whether the user has seen our explanation before the system prompt. */
  primed: boolean;
  setPrimed: () => void;
}
export const useLocationPrimer = create<LocationPermissionState>((set) => ({ primed: false, setPrimed: () => set({ primed: true }) }));

export async function locationPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  const { status } = await Location.getForegroundPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

const FIX_TIMEOUT_MS = 12_000;

/**
 * Asks the OS (call only after showing LocationPrimer). Returns the current position, or null when
 * permission is refused. Throws if no fix arrives in time: Android's getCurrentPosition can wait
 * indefinitely indoors or with location services off, which would leave the UI spinning.
 */
export async function requestCurrentPosition(): Promise<{ lat: number; lng: number } | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  // A fix from the last couple of minutes is good enough for a pickup point and returns instantly.
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 120_000, requiredAccuracy: 200 });
  if (recent) return { lat: recent.coords.latitude, lng: recent.coords.longitude };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const p = await Promise.race([
      // One-shot, so High costs little — and Balanced never wakes GPS on phones without network location.
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Location timed out')), FIX_TIMEOUT_MS);
      }),
    ]);
    return { lat: p.coords.latitude, lng: p.coords.longitude };
  } finally {
    clearTimeout(timer);
  }
}
