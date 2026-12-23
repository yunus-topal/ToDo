import { dayOfMonth, daysBetween, daysInMonth, formatDay, weekday, type Day } from './dates';

export type Recurrence =
  | { type: 'once'; date: Day }
  /** Every `every` days, counted from `anchor`. */
  | { type: 'interval'; every: number; anchor: Day }
  /** 0 is Sunday, 6 is Saturday. */
  | { type: 'weekly'; days: number[] }
  /** In a month that is too short, the task falls on the last day. */
  | { type: 'monthly'; days: number[] };

export function matches(rule: Recurrence, day: Day): boolean {
  switch (rule.type) {
    case 'once':
      return rule.date === day;
    case 'interval': {
      const gap = daysBetween(rule.anchor, day);
      return gap >= 0 && gap % rule.every === 0;
    }
    case 'weekly':
      return rule.days.includes(weekday(day));
    case 'monthly': {
      const length = daysInMonth(day);
      return rule.days.some((d) => Math.min(d, length) === dayOfMonth(day));
    }
  }
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Weekday numbers in the order they are shown, Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

export function describe(rule: Recurrence): string {
  switch (rule.type) {
    case 'once':
      return `Once, ${formatDay(rule.date)}`;
    case 'interval':
      return rule.every === 1 ? 'Every day' : `Every ${rule.every} days`;
    case 'weekly':
      return rule.days.length === 7
        ? 'Every day'
        : `Every ${WEEK_ORDER.filter((d) => rule.days.includes(d))
            .map((d) => WEEKDAY_NAMES[d])
            .join(', ')}`;
    case 'monthly':
      return `Monthly on the ${[...rule.days]
        .sort((a, b) => a - b)
        .map(ordinal)
        .join(', ')}`;
  }
}
