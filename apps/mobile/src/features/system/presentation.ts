import type { BookingMode } from '@tripmate/types';
import type { StatusTone } from '@tripmate/ui';

/** How a city's regulatory booking mode is described to users. */
export const bookingModePresentation: Record<
  BookingMode,
  { label: string; tone: StatusTone; detail: string }
> = {
  DISABLED: { label: 'Coming soon', tone: 'neutral', detail: 'Ride bookings are not open yet' },
  PILOT: { label: 'Pilot', tone: 'brand', detail: 'Open to pilot members' },
  PUBLIC: { label: 'Open', tone: 'success', detail: 'Open to everyone' },
};
