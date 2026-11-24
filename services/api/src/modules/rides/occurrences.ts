import { addDays, localDate, zonedToUtc } from '@tripmate/shared';
import type { DayOfWeek } from '@tripmate/types';

export const GENERATION_HORIZON_DAYS = 14;
/** Trips can't be published (or generated) closer than this to departure. */
export const MIN_LEAD_MINUTES = 10;

export interface RecurrenceRule {
  days: DayOfWeek[];
  /** "HH:mm" in the city timezone. */
  time: string;
  startDate: string;
  endDate: string | null;
}

/** Departure instants for a recurring offer between now and the horizon. */
export function upcomingDepartures(rule: RecurrenceRule, timeZone: string, now: Date, horizonDays = GENERATION_HORIZON_DAYS): Date[] {
  const today = localDate(now, timeZone).date;
  const from = rule.startDate > today ? rule.startDate : today;
  const until = addDays(today, horizonDays);
  const last = rule.endDate && rule.endDate < until ? rule.endDate : until;
  const out: Date[] = [];
  for (let date = from; date <= last; date = addDays(date, 1)) {
    const weekday = localDate(zonedToUtc(date, '12:00', timeZone), timeZone).weekday;
    if (!rule.days.includes(weekday)) continue;
    const at = zonedToUtc(date, rule.time, timeZone);
    if (at.getTime() >= now.getTime() + MIN_LEAD_MINUTES * 60_000) out.push(at);
  }
  return out;
}

/** "08:00" ↔ the 1970-01-01 Date Prisma uses for TIME columns. */
export const timeToDb = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);
export const timeFromDb = (d: Date) => d.toISOString().slice(11, 16);
export const dateToDb = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const dateFromDb = (d: Date) => d.toISOString().slice(0, 10);
