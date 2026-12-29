import { addDays, daysBetween, type Day } from './dates';
import { formatAmount } from './numbers';
import { matches, periodAt, type Period, type Recurrence } from './recurrence';

/**
 * The rule and target that apply from a given day. Editing a task adds a version instead of
 * rewriting the old one, so past days keep the percentages they had.
 */
export type TaskVersion = {
  from: Day;
  recurrence: Recurrence;
  /** The amount that counts as 100%. null means the task is simply done or not done. */
  target: number | null;
};

export type Task = {
  id: string;
  title: string;
  unit: string;
  labels: string[];
  /** Oldest first, never empty. */
  versions: TaskVersion[];
  /** HH:MM, or null for no reminder. */
  reminderTime: string | null;
  archivedOn: Day | null;
};

/** What the task editor produces. */
export type TaskDraft = {
  title: string;
  unit: string;
  labels: string[];
  recurrence: Recurrence;
  target: number | null;
  reminderTime: string | null;
  /** The first day the task can be due. */
  start: Day;
};

export type DueTask = {
  task: Task;
  /** The day that new amounts are logged on. */
  day: Day;
  /** Set for a task that runs over a period. */
  period: Period | null;
  target: number | null;
  /** What was logged on `day`, or in the whole period. */
  amount: number;
  /** 1 is 100%. */
  ratio: number;
  overdue: boolean;
};

/** Amount logged for a task on a day. */
export type AmountLookup = (taskId: string, day: Day) => number;

export function versionOn(task: Task, day: Day): TaskVersion | undefined {
  return task.versions.findLast((v) => v.from <= day);
}

export function currentVersion(task: Task): TaskVersion {
  return task.versions[task.versions.length - 1];
}

/** The version to work on that day, or undefined when there is nothing to do. */
function dueVersion(task: Task, day: Day): TaskVersion | undefined {
  if (task.archivedOn !== null && day >= task.archivedOn) return undefined;
  const version = versionOn(task, day);
  if (!version) return undefined;
  const { recurrence } = version;
  return recurrence.type === 'period' || matches(recurrence, day) ? version : undefined;
}

export function isDue(task: Task, day: Day): boolean {
  return dueVersion(task, day) !== undefined;
}

/** 1 is 100%. Can be above 1. A day with nothing logged is 0. */
export function completion(target: number | null, amount: number): number {
  return target === null ? (amount > 0 ? 1 : 0) : amount / target;
}

/** Amounts are always logged on the day they happened. A period's result is their sum. */
function totalIn(period: Period, taskId: string, amountOf: AmountLookup): number {
  let total = 0;
  for (let day = period.start; day <= period.end; day = addDays(day, 1)) {
    total += amountOf(taskId, day);
  }
  return total;
}

function itemOn(
  task: Task,
  day: Day,
  { recurrence, target }: TaskVersion,
  amountOf: AmountLookup,
): DueTask {
  const period = recurrence.type === 'period' ? periodAt(recurrence, day) : null;
  const amount = period ? totalIn(period, task.id, amountOf) : amountOf(task.id, day);
  return { task, day, period, target, amount, ratio: completion(target, amount), overdue: false };
}

export function percent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

export function newVersions({ start, recurrence, target }: TaskDraft): TaskVersion[] {
  // A period task covers the whole of its first period, so earlier days in it can be filled in.
  const from = recurrence.type === 'period' ? periodAt(recurrence, start).start : start;
  return [{ from, recurrence, target }];
}

export function editVersions(task: Task, draft: TaskDraft, today: Day): TaskVersion[] {
  const { recurrence, target } = draft;
  const current = currentVersion(task);
  if (
    current.target === target &&
    JSON.stringify(current.recurrence) === JSON.stringify(recurrence)
  ) {
    return task.versions;
  }
  // A task that never repeated, or hasn't started yet, has no history to protect.
  if (task.versions.every((v) => v.recurrence.type === 'once') || task.versions[0].from > today) {
    return newVersions(draft);
  }
  // A period has one target, so changing it applies to the whole of the current period.
  const from =
    recurrence.type === 'period' && current.recurrence.type === 'period'
      ? periodAt(recurrence, today).start
      : today;
  return [...task.versions.filter((v) => v.from < from), { from, recurrence, target }];
}

/**
 * Adds a gap from the day a task was archived until it is restored, so that the days in between
 * don't count as missed.
 */
export function restoredVersions(task: Task, today: Day): TaskVersion[] {
  const { archivedOn, versions } = task;
  const { recurrence, target } = currentVersion(task);
  if (archivedOn === null || recurrence.type === 'once') return versions;
  const from = recurrence.type === 'period' ? periodAt(recurrence, today).start : today;
  // Restored on the same day or in the same period, or archived before it began: nothing to skip.
  if (from <= archivedOn || currentVersion(task).from >= archivedOn) return versions;
  return [
    ...versions,
    { from: archivedOn, recurrence: { type: 'never' }, target },
    { from, recurrence, target },
  ];
}

/** Tasks to show for a day. Today also carries one-off tasks that were never finished. */
export function tasksFor(tasks: Task[], day: Day, today: Day, amountOf: AmountLookup): DueTask[] {
  const due: DueTask[] = [];
  for (const task of tasks) {
    const version = dueVersion(task, day);
    if (version) {
      due.push(itemOn(task, day, version, amountOf));
      continue;
    }
    if (day !== today || task.archivedOn !== null) continue;
    const current = currentVersion(task);
    if (current.recurrence.type !== 'once' || current.recurrence.date >= today) continue;
    const item = itemOn(task, current.recurrence.date, current, amountOf);
    if (item.ratio < 1) due.push({ ...item, overdue: true });
  }
  return due;
}

/** Leaves out period tasks: their result isn't known until the period ends. */
export function averageCompletion(items: DueTask[]): number | null {
  const daily = items.filter((i) => i.period === null);
  if (daily.length === 0) return null;
  return daily.reduce((sum, i) => sum + i.ratio, 0) / daily.length;
}

export type Reminder = { task: Task; day: Day; time: string; body: string };

/**
 * The next reminders to schedule, soonest first. Leaves out finished days and periods. A period
 * task also stays quiet on a day that already has something logged.
 */
export function upcomingReminders(
  tasks: Task[],
  amountOf: AmountLookup,
  isFuture: (day: Day, time: string) => boolean,
  today: Day,
  { days = 60, limit = 200 } = {},
): Reminder[] {
  const reminders: Reminder[] = [];
  const withTime = tasks
    .filter((t) => t.reminderTime !== null)
    .sort((a, b) => a.reminderTime!.localeCompare(b.reminderTime!));
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    for (const task of withTime) {
      const time = task.reminderTime!;
      const version = dueVersion(task, day);
      if (!version || !isFuture(day, time)) continue;
      const item = itemOn(task, day, version, amountOf);
      if (item.ratio >= 1 || (item.period && amountOf(task.id, day) > 0)) continue;
      reminders.push({ task, day, time, body: reminderText(item) });
      if (reminders.length === limit) return reminders;
    }
  }
  return reminders;
}

function reminderText({ task, day, period, target, amount }: DueTask): string {
  if (target === null) return 'Due today';
  if (!period) return `Today's target: ${formatAmount(target)} ${task.unit}`.trim();
  return `${progressText(task, amount, target)}, ${timeLeft(period, day)}`;
}

/** Such as "2 of 5 visits". */
export function progressText(task: Task, amount: number, target: number): string {
  return `${formatAmount(amount)} of ${formatAmount(target)} ${task.unit}`.trim();
}

export function timeLeft(period: Period, day: Day): string {
  const left = daysBetween(day, period.end);
  return left === 0 ? 'last day' : left === 1 ? '1 day left' : `${left} days left`;
}

/** Such as "3 of 5 done". */
export function reachedText(items: DueTask[]): string {
  return `${items.filter((i) => i.ratio >= 1).length} of ${items.length} done`;
}

/** Unfinished tasks first, otherwise in the same order. */
export function unfinishedFirst(items: DueTask[]): DueTask[] {
  return [...items.filter((i) => i.ratio < 1), ...items.filter((i) => i.ratio >= 1)];
}

/** What tapping "done" or "+1" does: the amount to store on the item's day. */
export function tappedAmount(item: DueTask, loggedThatDay: number): number {
  if (item.target === null) return item.amount > 0 ? 0 : 1;
  return loggedThatDay + 1;
}
