import { isDay, type Day } from './dates';
import { formatAmount } from './numbers';
import { resultsIn, summarize, type Summary } from './progress';
import { describe, type Period, type Recurrence } from './recurrence';
import type { Task, TaskDraft, TaskVersion } from './tasks';

/** A task as others see it: the rule and target, without history, labels or reminder. */
export type SharedTask = {
  title: string;
  unit: string;
  recurrence: Recurrence;
  target: number | null;
};

export type SharePreview = { name: string; compare: boolean; tasks: SharedTask[] };

export type Share = {
  id: string;
  /** Only known to the person who shared. */
  code: string | null;
  name: string;
  compare: boolean;
  titles: string[];
  /** Names of the other people who compare. */
  others: string[];
};

// ---- Codes ----

/** "ABCDE12345" becomes "ABCDE-12345". */
export function formatCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

/** Finds the code in what someone typed, or in a whole pasted message. */
export function findCode(text: string): string | null {
  const upper = text.toUpperCase();
  const match =
    /(?<![0-9A-Z])[0-9A-Z]{5}-[0-9A-Z]{5}(?![0-9A-Z])/.exec(upper) ??
    /^\s*(?:[0-9A-Z]\s*){10}$/.exec(upper);
  if (!match) return null;
  const code = match[0].replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return code.includes('U') ? null : code;
}

export function shareMessage(titles: string[], code: string): string {
  const what = titles.length === 1 ? `"${titles[0]}"` : `${titles.length} tasks`;
  return `I'm sharing ${what} with you in Todo. In the app, open Tasks, Sharing, Enter a code: ${formatCode(code)}`;
}

/** The draft for an imported copy, which starts today. */
export function importDraft(task: SharedTask, today: Day): TaskDraft {
  const { recurrence } = task;
  const isPast = recurrence.type === 'once' && recurrence.date < today;
  return {
    ...task,
    recurrence: isPast ? { type: 'once', date: today } : recurrence,
    labels: [],
    reminderTime: null,
    start: today,
  };
}

export function describeShared({ recurrence, target, unit }: SharedTask): string {
  const rule = describe(recurrence);
  return target === null ? rule : `${rule} · ${`${formatAmount(target)} ${unit}`.trim()}`;
}

// ---- Comparing ----

export type Participant = {
  person: number;
  name: string;
  me: boolean;
  item: number;
  title: string;
  task: Task;
  logs: Record<Day, number>;
};

export type ComparedPerson = { person: number; name: string; me: boolean; summary: Summary | null };
export type Comparison = {
  /** Average over all shared tasks, each counting equally. Best first. */
  people: ComparedPerson[];
  tasks: { item: number; title: string; people: ComparedPerson[] }[];
};

export function compareResults(participants: Participant[], range: Period, today: Day): Comparison {
  const rows = participants.map((p) => ({
    ...p,
    summary: summarize(resultsIn(p.task, range, today, (_id, day) => p.logs[day] ?? 0).settled),
  }));
  const people = [...groupBy(rows, (r) => r.person).values()].map((own) => {
    const summaries = own.flatMap((r) => r.summary ?? []);
    const total = (pick: (s: Summary) => number) => summaries.reduce((sum, s) => sum + pick(s), 0);
    return {
      person: own[0].person,
      name: own[0].name,
      me: own[0].me,
      summary:
        summaries.length === 0
          ? null
          : {
              average: total((s) => s.average) / summaries.length,
              count: total((s) => s.count),
              reached: total((s) => s.reached),
              missed: total((s) => s.missed),
            },
    };
  });
  const tasks = [...groupBy(rows, (r) => r.item).values()].map((same) => ({
    item: same[0].item,
    title: same[0].title,
    people: bestFirst(same.map(({ person, name, me, summary }) => ({ person, name, me, summary }))),
  }));
  return { people: bestFirst(people), tasks: tasks.sort((a, b) => a.item - b.item) };
}

function bestFirst(people: ComparedPerson[]): ComparedPerson[] {
  return people.sort((a, b) => (b.summary?.average ?? -1) - (a.summary?.average ?? -1));
}

function groupBy<T>(items: T[], keyOf: (item: T) => number): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

// ---- Reading what other people sent ----
// Anyone can store anything in their own account, and a broken rule would stop the app from
// opening. So everything is checked before use.

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const isCount = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;
const isDate = (value: unknown): value is Day =>
  typeof value === 'string' && isDay(value) && value >= '2000-01-01' && value <= '2200-01-01';
const isTarget = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && value > 0 && value <= 1e9);

function readDays(value: unknown, min: number, max: number): number[] | null {
  return Array.isArray(value) && value.length > 0 && value.every((d) => isCount(d, min, max))
    ? [...new Set<number>(value)].sort((a, b) => a - b)
    : null;
}

export function readRecurrence(value: unknown): Recurrence | null {
  if (!isObject(value)) return null;
  const { type, date, every, anchor, days, unit } = value;
  switch (type) {
    case 'never':
      return { type };
    case 'once':
      return isDate(date) ? { type, date } : null;
    case 'interval':
      return isCount(every, 1, 3650) && isDate(anchor) ? { type, every, anchor } : null;
    case 'weekly': {
      const list = readDays(days, 0, 6);
      return list && { type, days: list };
    }
    case 'monthly': {
      const list = readDays(days, 1, 31);
      return list && { type, days: list };
    }
    case 'period':
      return (unit === 'day' || unit === 'week' || unit === 'month') &&
        isCount(every, 1, 365) &&
        isDate(anchor)
        ? { type, unit, every, anchor }
        : null;
    default:
      return null;
  }
}

/** null when the share is damaged or comes from a newer version of the app. */
export function readPreview(value: unknown): SharePreview | null {
  if (!isObject(value) || !isText(value.name, 40) || !Array.isArray(value.tasks)) return null;
  const tasks: SharedTask[] = [];
  for (const raw of value.tasks) {
    const recurrence = isObject(raw) ? readRecurrence(raw.recurrence) : null;
    if (!isObject(raw) || !recurrence || recurrence.type === 'never') return null;
    const { title, unit, target } = raw;
    if (!isText(title, 200) || title === '' || !isText(unit, 40) || !isTarget(target)) return null;
    tasks.push({ title, unit, recurrence, target });
  }
  return tasks.length > 0 ? { name: value.name, compare: value.compare === true, tasks } : null;
}

export function readShares(value: unknown): Share[] {
  const texts = (list: unknown) =>
    Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string') : [];
  return (Array.isArray(value) ? value : []).filter(isObject).map((s) => ({
    id: String(s.id),
    code: typeof s.code === 'string' ? s.code : null,
    name: String(s.name),
    compare: s.compare === true,
    titles: texts(s.titles),
    others: texts(s.others),
  }));
}

/** Leaves out rows that can't be read, so one broken task doesn't hide the others. */
export function readParticipants(value: unknown): Participant[] {
  return (Array.isArray(value) ? value : []).flatMap((row) => readParticipant(row) ?? []);
}

function readParticipant(row: unknown): Participant | null {
  if (!isObject(row) || !Array.isArray(row.versions) || !isObject(row.logs)) return null;
  if (!isCount(row.person, 1, 1000) || !isCount(row.item, 0, 1000)) return null;
  const versions: TaskVersion[] = [];
  for (const raw of row.versions) {
    const recurrence = isObject(raw) ? readRecurrence(raw.recurrence) : null;
    if (!isObject(raw) || !recurrence || !isDate(raw.from) || !isTarget(raw.target)) return null;
    versions.push({ from: raw.from, recurrence, target: raw.target });
  }
  if (versions.length === 0 || versions.length > 1000) return null;
  versions.sort((a, b) => a.from.localeCompare(b.from));
  const logs = Object.entries(row.logs).filter(
    (entry): entry is [Day, number] =>
      isDate(entry[0]) && typeof entry[1] === 'number' && entry[1] >= 0 && entry[1] <= 1e9,
  );
  const title = String(row.title ?? '');
  return {
    person: row.person,
    name: String(row.name),
    me: row.me === true,
    item: row.item,
    title,
    task: {
      id: `${row.person}|${row.item}`,
      title,
      unit: String(row.unit ?? ''),
      labels: [],
      versions,
      reminderTime: null,
      archivedOn: isDate(row.archivedOn) ? row.archivedOn : null,
    },
    logs: Object.fromEntries(logs),
  };
}
