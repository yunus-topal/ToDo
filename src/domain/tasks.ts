import { addDays, type Day } from './dates';
import { matches, type Recurrence } from './recurrence';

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
  recurrence: Recurrence;
  target: number | null;
  reminderTime: string | null;
  /** The first day the task can be due. */
  start: Day;
};

export type DueTask = { task: Task; day: Day; amount: number; overdue: boolean };

/** Amount logged for a task on a day. */
export type AmountLookup = (taskId: string, day: Day) => number;

export function versionOn(task: Task, day: Day): TaskVersion | undefined {
  return task.versions.findLast((v) => v.from <= day);
}

export function currentVersion(task: Task): TaskVersion {
  return task.versions[task.versions.length - 1];
}

export function isDue(task: Task, day: Day): boolean {
  if (task.archivedOn !== null && day >= task.archivedOn) return false;
  const version = versionOn(task, day);
  return version !== undefined && matches(version.recurrence, day);
}

/** 1 is 100%. Can be above 1. A day with nothing logged is 0. */
export function completion(target: number | null, amount: number): number {
  return target === null ? (amount > 0 ? 1 : 0) : amount / target;
}

export function completionOn(task: Task, day: Day, amount: number): number {
  return completion(versionOn(task, day)?.target ?? null, amount);
}

export function percent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

export function newVersions(draft: TaskDraft): TaskVersion[] {
  return [{ from: draft.start, recurrence: draft.recurrence, target: draft.target }];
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
  return [...task.versions.filter((v) => v.from < today), { from: today, recurrence, target }];
}

/** Tasks to show for a day. Today also carries one-off tasks that were never finished. */
export function tasksFor(tasks: Task[], day: Day, today: Day, amountOf: AmountLookup): DueTask[] {
  const due: DueTask[] = [];
  for (const task of tasks) {
    if (isDue(task, day)) {
      due.push({ task, day, amount: amountOf(task.id, day), overdue: false });
      continue;
    }
    if (day !== today || task.archivedOn !== null) continue;
    const { recurrence } = currentVersion(task);
    if (recurrence.type !== 'once' || recurrence.date >= today) continue;
    const amount = amountOf(task.id, recurrence.date);
    if (completionOn(task, recurrence.date, amount) < 1) {
      due.push({ task, day: recurrence.date, amount, overdue: true });
    }
  }
  return due;
}

export function averageCompletion(items: DueTask[]): number | null {
  if (items.length === 0) return null;
  const sum = items.reduce((acc, i) => acc + completionOn(i.task, i.day, i.amount), 0);
  return sum / items.length;
}

export type Reminder = { task: Task; day: Day; time: string };

/** The next reminders to schedule, soonest first. Finished days are left out. */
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
      if (!isDue(task, day) || !isFuture(day, time)) continue;
      if (completionOn(task, day, amountOf(task.id, day)) >= 1) continue;
      reminders.push({ task, day, time });
      if (reminders.length === limit) return reminders;
    }
  }
  return reminders;
}
