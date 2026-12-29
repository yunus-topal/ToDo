import { addDays, firstOfMonth, formatMonth, formatRange, mondayOf, type Day } from './dates';
import { matches, periodAt, type Period } from './recurrence';
import {
  completion,
  currentVersion,
  type AmountLookup,
  type Task,
  type TaskVersion,
} from './tasks';

/** What came of one due day (`start` and `end` are the same) or of one period. */
export type Result = Period & {
  task: Task;
  target: number | null;
  amount: number;
  /** 1 is 100%. */
  ratio: number;
};

type TaskResults = {
  /** Oldest first. */
  settled: Result[];
  /** Today or the current period, while it can still reach its target. */
  open: Result | null;
};

/**
 * A result is settled once its last day has passed or its target is reached. A period belongs to
 * the range that holds its last day, so two ranges side by side never count it twice. The current
 * period belongs to a range that runs up to today.
 */
export function resultsIn(
  task: Task,
  range: Period,
  today: Day,
  amountOf: AmountLookup,
): TaskResults {
  const settled: Result[] = [];
  let open: Result | null = null;

  /** `cutoff` is the first day on which this version no longer applies, if there is one. */
  function add({ start, end }: Period, { target }: TaskVersion, cutoff: Day | null) {
    let amount = 0;
    for (let day = start; day <= end && (!cutoff || day < cutoff); day = addDays(day, 1)) {
      amount += amountOf(task.id, day);
    }
    const result = { start, end, task, target, amount, ratio: completion(target, amount) };
    if (result.ratio >= 1) settled.push(result);
    // A period that was cut short by an edit or by archiving never had its full time.
    else if (cutoff && end >= cutoff) return;
    else if (end < today) settled.push(result);
    else open = result;
  }

  task.versions.forEach((version, i) => {
    const { recurrence, from } = version;
    const cutoff = earliest(task.versions[i + 1]?.from ?? null, task.archivedOn);
    const last = cutoff && cutoff <= today ? addDays(cutoff, -1) : today;
    if (recurrence.type === 'period') {
      let period = periodAt(recurrence, from > range.start ? from : range.start);
      while (period.start <= last) {
        const isCurrent = period.end >= today && range.end >= today;
        if (period.end >= range.start && (period.end <= range.end || isCurrent)) {
          add(period, version, cutoff);
        }
        period = periodAt(recurrence, addDays(period.end, 1));
      }
      return;
    }
    const end = last < range.end ? last : range.end;
    for (let day = from > range.start ? from : range.start; day <= end; day = addDays(day, 1)) {
      if (matches(recurrence, day)) add({ start: day, end: day }, version, cutoff);
    }
  });
  return { settled, open };
}

function earliest(a: Day | null, b: Day | null): Day | null {
  return a && b ? (a < b ? a : b) : (a ?? b);
}

export type Summary = {
  /** 1 is 100%. */
  average: number;
  count: number;
  reached: number;
  /** Nothing was logged at all. */
  missed: number;
};

export function summarize(results: Result[]): Summary | null {
  if (results.length === 0) return null;
  return {
    average: mean(results.map((r) => r.ratio)),
    count: results.length,
    reached: results.filter((r) => r.ratio >= 1).length,
    missed: results.filter((r) => r.amount === 0).length,
  };
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

export type TaskProgress = {
  /** null for the group that holds all one-off tasks. */
  task: Task | null;
  settled: Result[];
  open: Result | null;
  summary: Summary | null;
};

export type Progress = {
  tasks: TaskProgress[];
  /** The average counts every task equally, so a daily task doesn't drown out a monthly one. */
  total: Summary | null;
};

export function progressIn(
  tasks: Task[],
  range: Period,
  today: Day,
  amountOf: AmountLookup,
): Progress {
  const groups: TaskProgress[] = [];
  const oneOff: Result[] = [];
  for (const task of tasks) {
    const { settled, open } = resultsIn(task, range, today, amountOf);
    if (currentVersion(task).recurrence.type === 'once') oneOff.push(...settled);
    else if (settled.length > 0 || open) {
      groups.push({ task, settled, open, summary: summarize(settled) });
    }
  }
  if (oneOff.length > 0) {
    oneOff.sort((a, b) => a.start.localeCompare(b.start));
    groups.push({ task: null, settled: oneOff, open: null, summary: summarize(oneOff) });
  }
  const summaries = groups.flatMap((g) => g.summary ?? []);
  const total = summarize(groups.flatMap((g) => g.settled));
  return {
    tasks: groups,
    total: total && { ...total, average: mean(summaries.map((s) => s.average)) },
  };
}

/** Results of the periods before the current one, newest first. */
export function pastPeriods(task: Task, today: Day, amountOf: AmountLookup, limit = 12): Result[] {
  const everything = { start: task.versions[0].from, end: today };
  return resultsIn(task, everything, today, amountOf)
    .settled.filter((r) => r.end < today && r.start < r.end)
    .reverse()
    .slice(0, limit);
}

export type Bar = Period & { results: Result[]; ratio: number };
export type BarSize = 'result' | 'week' | 'month';

const MAX_BARS = 31;

/** One bar per result, or averages per week or month when that would be too many bars. */
export function chartBars(results: Result[]): { size: BarSize; bars: Bar[] } {
  const single = results.map((r) => ({
    start: r.start,
    end: r.end,
    results: [r],
    ratio: r.ratio,
  }));
  if (single.length <= MAX_BARS) return { size: 'result', bars: single };
  const weeks = groupBars(results, (r) => {
    const start = mondayOf(r.end);
    return { start, end: addDays(start, 6) };
  });
  if (weeks.length <= MAX_BARS) return { size: 'week', bars: weeks };
  const months = groupBars(results, (r) => ({
    start: firstOfMonth(r.end),
    end: addDays(firstOfMonth(r.end, 1), -1),
  }));
  return { size: 'month', bars: months };
}

function groupBars(results: Result[], blockOf: (result: Result) => Period): Bar[] {
  const bars = new Map<Day, Bar>();
  for (const result of results) {
    const block = blockOf(result);
    const bar = bars.get(block.start) ?? { ...block, results: [], ratio: 0 };
    bar.results.push(result);
    bars.set(block.start, bar);
  }
  return [...bars.values()].map((b) => ({ ...b, ratio: mean(b.results.map((r) => r.ratio)) }));
}

/** A whole month is "Dec 2026", because a chart of a year can show the same month twice. */
export function barLabel({ start, end }: Bar): string {
  return start === firstOfMonth(start) && end === addDays(firstOfMonth(start, 1), -1)
    ? formatMonth(start)
    : formatRange(start, end);
}
