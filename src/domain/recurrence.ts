import {
  addDays,
  dayOfMonth,
  daysBetween,
  daysInMonth,
  firstOfMonth,
  formatDay,
  mondayOf,
  monthsBetween,
  weekday,
  type Day,
} from './dates';

/** Due on certain days. Each of those days has its own result. */
export type DayRule =
  | { type: 'once'; date: Day }
  /** Every `every` days, counted from `anchor`. */
  | { type: 'interval'; every: number; anchor: Day }
  /** 0 is Sunday, 6 is Saturday. */
  | { type: 'weekly'; days: number[] }
  /** In a month that is too short, the task falls on the last day. */
  | { type: 'monthly'; days: number[] };

export type PeriodUnit = 'day' | 'week' | 'month';

/**
 * Open on every day, with one result for the whole period. Periods are blocks of `every` units.
 * The block holding `anchor` is one of them. Weeks start on Monday and months on the 1st.
 */
export type PeriodRule = { type: 'period'; unit: PeriodUnit; every: number; anchor: Day };

/** Fills the time a task spent archived. */
export type NeverRule = { type: 'never' };

export type Recurrence = DayRule | PeriodRule | NeverRule;

/** Both ends are included. */
export type Period = { start: Day; end: Day };

export function periodAt(rule: PeriodRule, day: Day): Period {
  if (rule.unit === 'month') {
    const block = Math.floor(monthsBetween(rule.anchor, day) / rule.every);
    return {
      start: firstOfMonth(rule.anchor, block * rule.every),
      end: addDays(firstOfMonth(rule.anchor, (block + 1) * rule.every), -1),
    };
  }
  const first = rule.unit === 'week' ? mondayOf(rule.anchor) : rule.anchor;
  const length = rule.unit === 'week' ? rule.every * 7 : rule.every;
  const start = addDays(first, Math.floor(daysBetween(first, day) / length) * length);
  return { start, end: addDays(start, length - 1) };
}

export function matches(rule: DayRule | NeverRule, day: Day): boolean {
  switch (rule.type) {
    case 'never':
      return false;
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

/** Such as "D", "W" or "2W". Empty for a task that doesn't repeat. */
export function ruleLetter(rule: Recurrence): string {
  const count = (n: number) => (n === 1 ? '' : String(n));
  switch (rule.type) {
    case 'never':
    case 'once':
      return '';
    case 'period':
      return count(rule.every) + { day: 'D', week: 'W', month: 'M' }[rule.unit];
    case 'interval':
      return `${count(rule.every)}D`;
    case 'weekly':
      return rule.days.length === 7 ? 'D' : 'W';
    case 'monthly':
      return 'M';
  }
}

export const REPEAT_KINDS = ['daily', 'weekly', 'monthly', 'once'] as const;
export type RepeatKind = (typeof REPEAT_KINDS)[number];

/** Groups rules by the unit in `ruleLetter`, so "3D" is daily and "2W" is weekly. */
export function repeatKind(rule: Recurrence): RepeatKind | null {
  switch (rule.type) {
    case 'never':
      return null;
    case 'once':
      return 'once';
    case 'period':
      return ({ day: 'daily', week: 'weekly', month: 'monthly' } as const)[rule.unit];
    case 'interval':
      return 'daily';
    case 'weekly':
      return rule.days.length === 7 ? 'daily' : 'weekly';
    case 'monthly':
      return 'monthly';
  }
}

export function describe(rule: Recurrence): string {
  switch (rule.type) {
    case 'never':
      return 'Never';
    case 'period':
      return rule.every === 1 ? `Each ${rule.unit}` : `Each ${rule.every}-${rule.unit} period`;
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
