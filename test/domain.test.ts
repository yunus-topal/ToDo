import { describe, expect, it } from 'vitest';

import { addDays, daysInMonth, type Day } from '../src/domain/dates';
import { describe as describeRule, matches, type Recurrence } from '../src/domain/recurrence';
import {
  averageCompletion,
  completion,
  editVersions,
  isDue,
  newVersions,
  percent,
  tasksFor,
  upcomingReminders,
  type Task,
  type TaskDraft,
} from '../src/domain/tasks';

function dueDays(rule: Recurrence, from: Day, count: number): Day[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i)).filter((d) => matches(rule, d));
}

function task(patch: Partial<Task> = {}, recurrence: Recurrence = daily('2026-01-01')): Task {
  return {
    id: 'a',
    title: 'Read',
    unit: 'minutes',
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

describe('completion', () => {
  it('goes above 100%', () => {
    expect(percent(completion(15, 20))).toBe('133%');
    expect(completion(null, 1)).toBe(1);
  });

  it('counts a missed day as 0', () => {
    const t = task();
    const items = [
      { task: t, day: '2026-01-05', amount: 20, overdue: false },
      { task: t, day: '2026-01-06', amount: 0, overdue: false },
    ];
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
