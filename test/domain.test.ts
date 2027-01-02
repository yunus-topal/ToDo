import { describe, expect, it } from 'vitest';

import { addDays, daysInMonth, type Day } from '../src/domain/dates';
import {
  describe as describeRule,
  matches,
  repeatKind,
  ruleLetter,
  periodAt,
  type DayRule,
  type PeriodRule,
  type Recurrence,
} from '../src/domain/recurrence';
import { addLabel, allLabels, colorOf, withLabels } from '../src/domain/labels';
import { pastPeriods } from '../src/domain/progress';
import {
  averageCompletion,
  completion,
  editVersions,
  isDue,
  newVersions,
  percent,
  tasksFor,
  upcomingReminders,
  type AmountLookup,
  type Task,
  type TaskDraft,
} from '../src/domain/tasks';

function dueDays(rule: DayRule, from: Day, count: number): Day[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i)).filter((d) => matches(rule, d));
}

function task(patch: Partial<Task> = {}, recurrence: Recurrence = daily('2026-01-01')): Task {
  return {
    id: 'a',
    title: 'Read',
    unit: 'minutes',
    labels: [],
    versions: [{ from: '2026-01-01', recurrence, target: 15 }],
    reminderTime: null,
    archivedOn: null,
    ...patch,
  };
}

const daily = (anchor: Day): Recurrence => ({ type: 'interval', every: 1, anchor });
const draft = (patch: Partial<TaskDraft>): TaskDraft => ({
  title: 'Read',
  unit: 'minutes',
  labels: [],
  recurrence: daily('2026-01-01'),
  target: 15,
  reminderTime: null,
  start: '2026-01-01',
  ...patch,
});

describe('recurrence', () => {
  it('repeats every X days from its anchor, across months and clock changes', () => {
    expect(dueDays({ type: 'interval', every: 3, anchor: '2026-03-27' }, '2026-03-25', 12)).toEqual(
      ['2026-03-27', '2026-03-30', '2026-04-02', '2026-04-05'],
    );
  });

  it('repeats on chosen weekdays', () => {
    // 2026-12-22 is a Tuesday.
    expect(dueDays({ type: 'weekly', days: [2, 5] }, '2026-12-21', 9)).toEqual([
      '2026-12-22',
      '2026-12-25',
      '2026-12-29',
    ]);
  });

  it('repeats on a day of the month', () => {
    expect(dueDays({ type: 'monthly', days: [3] }, '2026-01-01', 70)).toEqual([
      '2026-01-03',
      '2026-02-03',
      '2026-03-03',
    ]);
  });

  it('uses the last day of a month that is too short', () => {
    expect(dueDays({ type: 'monthly', days: [31] }, '2028-01-31', 62)).toEqual([
      '2028-01-31',
      '2028-02-29',
      '2028-03-31',
    ]);
    expect(daysInMonth('2027-02-10')).toBe(28);
  });

  it('describes rules in words', () => {
    expect(describeRule({ type: 'interval', every: 3, anchor: '2026-01-01' })).toBe('Every 3 days');
    expect(describeRule({ type: 'weekly', days: [0, 2, 5] })).toBe('Every Tue, Fri, Sun');
    expect(describeRule({ type: 'monthly', days: [22, 3, 11] })).toBe(
      'Monthly on the 3rd, 11th, 22nd',
    );
  });
});

describe('rule letters', () => {
  it.each<[string, Recurrence]>([
    ['D', daily('2026-01-01')],
    ['3D', { type: 'interval', every: 3, anchor: '2026-01-01' }],
    ['W', { type: 'weekly', days: [1, 4] }],
    ['M', { type: 'monthly', days: [1] }],
    ['2W', { type: 'period', unit: 'week', every: 2, anchor: '2026-01-01' }],
    ['M', { type: 'period', unit: 'month', every: 1, anchor: '2026-01-01' }],
    ['', { type: 'once', date: '2026-01-01' }],
  ])('shows %s', (letter, rule) => expect(ruleLetter(rule)).toBe(letter));
});

describe('repeat kinds', () => {
  it.each<[string | null, Recurrence]>([
    ['daily', daily('2026-01-01')],
    ['daily', { type: 'interval', every: 3, anchor: '2026-01-01' }],
    ['daily', { type: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] }],
    ['daily', { type: 'period', unit: 'day', every: 10, anchor: '2026-01-01' }],
    ['weekly', { type: 'weekly', days: [2, 5] }],
    ['weekly', { type: 'period', unit: 'week', every: 2, anchor: '2026-01-01' }],
    ['monthly', { type: 'monthly', days: [3] }],
    ['monthly', { type: 'period', unit: 'month', every: 1, anchor: '2026-01-01' }],
    ['once', { type: 'once', date: '2026-01-01' }],
    [null, { type: 'never' }],
  ])('puts a rule under %s', (kind, rule) => expect(repeatKind(rule)).toBe(kind));
});

describe('completion', () => {
  it('goes above 100%', () => {
    expect(percent(completion(15, 20))).toBe('133%');
    expect(completion(null, 1)).toBe(1);
  });

  it('counts a missed day as 0', () => {
    const t = task();
    const items = ['2026-01-05', '2026-01-06'].flatMap((day) =>
      tasksFor([t], day, day, (_id, d) => (d === '2026-01-05' ? 20 : 0)),
    );
    expect(percent(averageCompletion(items)!)).toBe('67%');
    expect(averageCompletion([])).toBeNull();
  });
});

describe('editing', () => {
  it('leaves past days on the old rule and target', () => {
    const before = task();
    const weekly: Recurrence = { type: 'weekly', days: [1] };
    const after = {
      ...before,
      versions: editVersions(before, draft({ recurrence: weekly, target: 30 }), '2026-02-01'),
    };
    expect(after.versions).toHaveLength(2);
    expect(isDue(after, '2026-01-31')).toBe(true);
    expect(isDue(after, '2026-02-01')).toBe(false); // a Sunday
    expect(isDue(after, '2026-02-02')).toBe(true);
  });

  it('keeps one version per day and none for an unchanged rule', () => {
    const before = task();
    expect(editVersions(before, draft({ title: 'New name' }), '2026-02-01')).toBe(before.versions);
    const once = { ...before, versions: editVersions(before, draft({ target: 20 }), '2026-02-01') };
    expect(editVersions(once, draft({ target: 25 }), '2026-02-01').map((v) => v.target)).toEqual([
      15, 25,
    ]);
  });

  it('is not due before it starts or after it is archived', () => {
    const t = task({
      versions: newVersions(draft({ start: '2026-01-10' })),
      archivedOn: '2026-01-12',
    });
    expect(
      ['2026-01-09', '2026-01-10', '2026-01-11', '2026-01-12'].map((d) => isDue(t, d)),
    ).toEqual([false, true, true, false]);
  });
});

describe('today', () => {
  const once = task({}, { type: 'once', date: '2026-01-03' });

  it('carries an unfinished one-off task until it is done', () => {
    expect(tasksFor([once], '2026-01-05', '2026-01-05', () => 0)).toMatchObject([
      { day: '2026-01-03', overdue: true },
    ]);
    expect(tasksFor([once], '2026-01-05', '2026-01-05', () => 15)).toEqual([]);
    expect(tasksFor([once], '2026-01-04', '2026-01-05', () => 0)).toEqual([]);
  });

  it('does not carry a missed repeating task', () => {
    const weekly = task({}, { type: 'weekly', days: [1] });
    expect(tasksFor([weekly], '2026-01-06', '2026-01-06', () => 0)).toEqual([]);
  });
});

describe('reminders', () => {
  it('skips finished days and times that have passed', () => {
    const early = task({ id: 'early', reminderTime: '08:00' });
    const late = task({ id: 'late', reminderTime: '20:00' });
    const result = upcomingReminders(
      [late, early, task({ id: 'none' })],
      (id, day) => (id === 'late' && day === '2026-01-05' ? 15 : 0),
      (day, time) => `${day} ${time}` > '2026-01-05 12:00',
      '2026-01-05',
      { days: 2 },
    );
    expect(result.map((r) => `${r.task.id} ${r.day}`)).toEqual([
      'early 2026-01-06',
      'late 2026-01-06',
    ]);
  });

  it('stops at the limit', () => {
    const t = task({ reminderTime: '08:00' });
    expect(
      upcomingReminders(
        [t],
        () => 0,
        () => true,
        '2026-01-05',
        { limit: 3 },
      ),
    ).toHaveLength(3);
  });
});

describe('period tasks', () => {
  const weekly: PeriodRule = { type: 'period', unit: 'week', every: 1, anchor: '2026-12-24' };
  const logs: Record<string, number> = {
    '2026-12-13': 1, // Sunday
    '2026-12-14': 1, // Monday
    '2026-12-16': 2,
    '2026-12-20': 1, // Sunday
    '2026-12-21': 1, // Monday
    '2026-12-23': 1,
  };
  const amountOf = (_id: string, day: Day) => logs[day] ?? 0;
  const gym = (patch: Partial<Task> = {}): Task => ({
    ...task({ title: 'Gym', unit: 'visits' }),
    versions: [{ from: '2026-12-07', recurrence: weekly, target: 4 }],
    ...patch,
  });
  const at = (rule: PeriodRule, day: Day) => Object.values(periodAt(rule, day)).join(' ');

  it('splits time into weeks from Monday, months from the 1st, and blocks of days', () => {
    expect(at(weekly, '2026-12-21')).toBe('2026-12-21 2026-12-27');
    expect(at(weekly, '2026-12-20')).toBe('2026-12-14 2026-12-20');
    const month: PeriodRule = { type: 'period', unit: 'month', every: 1, anchor: '2026-12-24' };
    expect(at(month, '2028-02-10')).toBe('2028-02-01 2028-02-29');
    const days: PeriodRule = { type: 'period', unit: 'day', every: 3, anchor: '2026-12-24' };
    expect(at(days, '2026-12-26')).toBe('2026-12-24 2026-12-26');
    expect(at(days, '2026-12-27')).toBe('2026-12-27 2026-12-29');
    expect(at(days, '2026-12-23')).toBe('2026-12-21 2026-12-23');
  });

  it('supports blocks of several weeks or months', () => {
    expect(at({ ...weekly, every: 2 }, '2027-01-04')).toBe('2027-01-04 2027-01-17');
    expect(at({ ...weekly, every: 2 }, '2026-12-20')).toBe('2026-12-07 2026-12-20');
    const quarter: PeriodRule = { type: 'period', unit: 'month', every: 3, anchor: '2026-10-05' };
    expect(at(quarter, '2026-12-31')).toBe('2026-10-01 2026-12-31');
    expect(at(quarter, '2027-01-01')).toBe('2027-01-01 2027-03-31');
  });

  it('adds up the period, starts again at 0, and stays visible past the target', () => {
    const show = (day: Day) => tasksFor([gym()], day, day, amountOf)[0];
    expect(show('2026-12-19')).toMatchObject({ amount: 4, ratio: 1 });
    expect(show('2026-12-24')).toMatchObject({ amount: 2, ratio: 0.5 });
    expect(show('2026-12-28')).toMatchObject({ amount: 0, ratio: 0 });
    const over = tasksFor([gym()], '2026-12-24', '2026-12-24', (_id, d) =>
      d < '2026-12-24' ? 2 : 0,
    );
    expect(over[0].ratio).toBe(1.5);
    expect(averageCompletion(over)).toBeNull();
  });

  it('keeps the result of every past period', () => {
    expect(pastPeriods(gym(), '2026-12-24', amountOf).map((p) => [p.start, p.amount])).toEqual([
      ['2026-12-14', 4],
      ['2026-12-07', 1],
    ]);
  });

  it('applies a new target to the current period but not to earlier ones', () => {
    const versions = editVersions(gym(), draft({ recurrence: weekly, target: 1 }), '2026-12-24');
    const edited = gym({ versions });
    expect(tasksFor([edited], '2026-12-21', '2026-12-24', amountOf)[0].ratio).toBe(2);
    expect(pastPeriods(edited, '2026-12-24', amountOf)[0].ratio).toBe(1);
  });

  it('counts what was already logged this week when a day task becomes weekly', () => {
    // The step 1 workaround: a Sunday task, logged ahead on the coming Sunday.
    const sunday = gym({
      versions: [{ from: '2026-12-01', recurrence: { type: 'weekly', days: [0] }, target: 5 }],
    });
    const versions = editVersions(sunday, draft({ recurrence: weekly, target: 5 }), '2026-12-24');
    const ahead = (_id: string, day: Day) => (day === '2026-12-27' ? 3 : 0);
    const edited = gym({ versions });
    expect(tasksFor([edited], '2026-12-24', '2026-12-24', ahead)[0].amount).toBe(3);
    expect(isDue(edited, '2026-12-20')).toBe(true);
    expect(isDue(edited, '2026-12-22')).toBe(false);
  });

  it('starts a new task at the beginning of its period', () => {
    const [version] = newVersions(draft({ recurrence: weekly, start: '2026-12-24' }));
    expect(version.from).toBe('2026-12-21');
  });

  it('reminds daily until the target is reached, but not on a day with a visit', () => {
    const remind = (amounts: AmountLookup, today: Day) =>
      upcomingReminders([gym({ reminderTime: '18:00' })], amounts, () => true, today, { days: 5 });
    // Wednesday already has a visit.
    expect(remind(amountOf, '2026-12-23').map((r) => [r.day, r.body])).toEqual([
      ['2026-12-24', '2 of 4 visits, 3 days left'],
      ['2026-12-25', '2 of 4 visits, 2 days left'],
      ['2026-12-26', '2 of 4 visits, 1 day left'],
      ['2026-12-27', '2 of 4 visits, last day'],
    ]);
    // Reached: silent until Monday.
    expect(
      remind((_id, d) => (d === '2026-12-23' ? 4 : 0), '2026-12-24').map((r) => r.day),
    ).toEqual(['2026-12-28']);
  });
});

describe('labels', () => {
  const tasks = [
    task({ id: 'a', labels: ['Health', 'Morning'] }),
    task({ id: 'b', labels: ['Books'] }),
    task({ id: 'c' }),
  ];
  const ids = (chosen: string[]) => withLabels(tasks, chosen).map((t) => t.id);

  it('filters by any of the chosen labels', () => {
    expect(allLabels(tasks)).toEqual(['Books', 'Health', 'Morning']);
    expect(ids([])).toEqual(['a', 'b', 'c']);
    expect(ids(['Morning'])).toEqual(['a']);
    expect(ids(['Morning', 'Books'])).toEqual(['a', 'b']);
  });

  it('gives every label a color until one is picked', () => {
    expect(colorOf('Health', new Map())).toBe(colorOf('Health', new Map([['Books', 'red']])));
    expect(colorOf('Health', new Map([['Health', 'red']]))).toBe('red');
    // A color from a newer version of the app.
    expect(colorOf('Health', new Map([['Health', 'teal']]))).toBe(colorOf('Health', new Map()));
  });

  it('reuses a known label that differs only in capitals or spaces', () => {
    expect(addLabel([], '  health ', ['Health'])).toEqual(['Health']);
    expect(addLabel(['Health'], 'HEALTH', [])).toEqual(['Health']);
    expect(addLabel([], 'Deep  work', [])).toEqual(['Deep work']);
    expect(addLabel(['Health'], '  ', [])).toEqual(['Health']);
  });
});
