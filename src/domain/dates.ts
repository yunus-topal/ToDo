/** A calendar day in the user's own time zone, as YYYY-MM-DD. Sorts correctly as text. */
export type Day = string;

const MS_PER_DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Day arithmetic runs in UTC so that daylight saving changes can't skip or repeat a day.
const toUtc = (day: Day) => Date.parse(`${day}T00:00:00Z`);

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toUtc(value);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function addDays(day: Day, count: number): Day {
  return new Date(toUtc(day) + count * MS_PER_DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((toUtc(to) - toUtc(from)) / MS_PER_DAY);
}

/** 0 is Sunday, 6 is Saturday. */
export function weekday(day: Day): number {
  return new Date(toUtc(day)).getUTCDay();
}

export function dayOfMonth(day: Day): number {
  return Number(day.slice(8, 10));
}

export function daysInMonth(day: Day): number {
  return new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();
}

/** The moment a clock time (HH:MM) falls on a day, in the device's time zone. */
export function atTime(day: Day, time: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

export function formatDay(day: Day): string {
  return new Date(toUtc(day)).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** The Monday of the week a day is in. */
export function mondayOf(day: Day): Day {
  return addDays(day, -((weekday(day) + 6) % 7));
}

/** The first day of the month that is `count` months after the month of `day`. */
export function firstOfMonth(day: Day, count = 0): Day {
  const first = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + count, 1));
  return first.toISOString().slice(0, 10);
}

export function monthsBetween(from: Day, to: Day): number {
  const index = (day: Day) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
  return index(to) - index(from);
}

/** Such as "28 Dec to 3 Jan". */
export function formatRange(start: Day, end: Day): string {
  const short = (day: Day) =>
    new Date(toUtc(day)).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  return start === end ? short(start) : `${short(start)} to ${short(end)}`;
}

/** Such as "Dec 2026". */
export function formatMonth(day: Day): string {
  return new Date(toUtc(day)).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
