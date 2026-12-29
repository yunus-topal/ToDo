import { describe, expect, it } from 'vitest';

import { addDays, type Day } from '../src/domain/dates';
import { barLabel, chartBars, progressIn, resultsIn } from '../src/domain/progress';
import type { Recurrence } from '../src/domain/recurrence';
import { restoredVersions, tasksFor, type Task } from '../src/domain/tasks';

const daily: Recurrence = { type: 'interval', every: 1, anchor: '2026-12-01' };
const weekly: Recurrence = { type: 'period', unit: 'week', every: 1, anchor: '2026-12-01' };

function task(recurrence: Recurrence, target: number | null, patch: Partial<Task> = {}): Task {
  return {
    id: 'a',
    title: 'Read',
    unit: 'minutes',
    labels: [],
    versions: [{ from: '2026-12-01', recurrence, target }],
    reminderTime: null,
    archivedOn: null,
    ...patch,
  };
}

const lookup =
  (logs: Record<string, number>) =>
  (id: string, day: Day): number =>
    logs[`${id} ${day}`] ?? logs[day] ?? 0;
const none = lookup({});
const days = (results: { start: Day }[]) => results.map((r) => r.start.slice(8));

// 2026-12-07, 14, 21 and 28 are Mondays.
describe('results of day tasks', () => {
  it('counts a missed day as 0', () => {
    const { total } = progressIn(
      [task(daily, 15)],
      { start: '2026-12-10', end: '2026-12-12' },
      '2026-12-20',
      lookup({ '2026-12-10': 20, '2026-12-11': 10 }),
    );
    expect(total!.average).toBeCloseTo((20 / 15 + 10 / 15) / 3);
    expect(total).toMatchObject({ count: 3, reached: 1, missed: 1 });
  });

  it('leaves today open until its target is reached', () => {
    const range = { start: '2026-12-10', end: '2026-12-12' };
    const partly = resultsIn(task(daily, 15), range, '2026-12-12', lookup({ '2026-12-12': 5 }));
    expect(days(partly.settled)).toEqual(['10', '11']);
    expect(partly.open).toMatchObject({ start: '2026-12-12', amount: 5 });
    const done = resultsIn(task(daily, 15), range, '2026-12-12', lookup({ '2026-12-12': 15 }));
    expect(days(done.settled)).toEqual(['10', '11', '12']);
    expect(done.open).toBeNull();
  });

  it('ignores days before the task began, after it was archived, and in the future', () => {
    const range = { start: '2026-11-01', end: '2027-01-31' };
    const count = (t: Task, today: Day) => resultsIn(t, range, today, none).settled.length;
    expect(count(task(daily, 15), '2026-12-05')).toBe(4);
    expect(count(task(daily, 15, { archivedOn: '2026-12-03' }), '2026-12-05')).toBe(2);
  });

  it('judges each day by the target it had', () => {
    const edited = task(daily, 10);
    edited.versions.push({ from: '2026-12-03', recurrence: daily, target: 20 });
    const { settled } = resultsIn(
      edited,
      { start: '2026-12-02', end: '2026-12-03' },
      '2026-12-09',
      () => 10,
    );
    expect(settled.map((r) => r.ratio)).toEqual([1, 0.5]);
  });
});

describe('results of period tasks', () => {
  const gym = task(weekly, 2);

  it('counts a period in the range that holds its last day', () => {
    const inRange = (start: Day, end: Day) =>
      days(resultsIn(gym, { start, end }, '2026-12-30', none).settled);
    expect(inRange('2026-12-01', '2026-12-15')).toEqual(['30', '07']);
    expect(inRange('2026-12-16', '2026-12-27')).toEqual(['14', '21']);
  });

  it('leaves the current period open until its target is reached', () => {
    const range = { start: '2026-12-21', end: '2026-12-30' };
    const once = resultsIn(gym, range, '2026-12-30', lookup({ '2026-12-28': 1 }));
    expect(days(once.settled)).toEqual(['21']);
    expect(once.open).toMatchObject({ start: '2026-12-28', amount: 1 });
    const twice = resultsIn(gym, range, '2026-12-30', lookup({ '2026-12-28': 3 }));
    expect(twice.settled.map((r) => r.ratio)).toEqual([0, 1.5]);
    // A range in the past doesn't include it.
    expect(
      resultsIn(gym, { ...range, end: '2026-12-29' }, '2026-12-30', lookup({ '2026-12-28': 3 }))
        .settled.length,
    ).toBe(1);
  });

  it('drops a period cut short by archiving, unless it was reached', () => {
    const archived = { ...gym, archivedOn: '2026-12-16' };
    const range = { start: '2026-12-07', end: '2026-12-30' };
    expect(days(resultsIn(archived, range, '2026-12-30', none).settled)).toEqual(['07']);
    expect(
      days(resultsIn(archived, range, '2026-12-30', lookup({ '2026-12-14': 2 })).settled),
    ).toEqual(['07', '14']);
  });
});

describe('restoring an archived task', () => {
  const range = { start: '2026-12-01', end: '2026-12-30' };
  const restore = (t: Task, today: Day): Task => ({
    ...t,
    versions: restoredVersions(t, today),
    archivedOn: null,
  });

  it('does not count the days in the archive as missed', () => {
    const restored = restore(task(daily, 15, { archivedOn: '2026-12-03' }), '2026-12-28');
    expect(days(resultsIn(restored, range, '2026-12-30', none).settled)).toEqual([
      '01',
      '02',
      '28',
      '29',
    ]);
    expect(tasksFor([restored], '2026-12-10', '2026-12-30', none)).toEqual([]);
    expect(tasksFor([restored], '2026-12-30', '2026-12-30', none)).toHaveLength(1);
  });

  it('continues a period task with the whole current period', () => {
    const restored = restore(task(weekly, 2, { archivedOn: '2026-12-09' }), '2026-12-23');
    expect(days(resultsIn(restored, range, '2026-12-30', none).settled)).toEqual(['30', '21']);
  });

  it('changes nothing within the same day or period', () => {
    const day = task(daily, 15, { archivedOn: '2026-12-03' });
    expect(restoredVersions(day, '2026-12-03')).toBe(day.versions);
    const period = task(weekly, 2, { archivedOn: '2026-12-08' });
    expect(restoredVersions(period, '2026-12-11')).toBe(period.versions);
  });
});

describe('overview', () => {
  it('counts every task equally and groups one-off tasks', () => {
    const once = (id: string, date: Day): Task => ({
      ...task({ type: 'once', date }, null),
      id,
    });
    const { tasks, total } = progressIn(
      [
        once('x', '2026-12-09'),
        task(daily, 1),
        { ...task(weekly, 1), id: 'w' },
        once('y', '2026-12-08'),
      ],
      { start: '2026-12-07', end: '2026-12-13' },
      '2026-12-20',
      lookup({ 'w 2026-12-08': 2, 'x 2026-12-09': 1 }),
    );
    expect(tasks.map((t) => t.task?.id ?? null)).toEqual(['a', 'w', null]);
    expect(tasks[2].settled.map((r) => r.task.id)).toEqual(['y', 'x']);
    // 0% daily, 200% weekly, 50% one-off.
    expect(total!.average).toBeCloseTo(2.5 / 3);
    expect(total).toMatchObject({ count: 10, reached: 2, missed: 8 });
  });

  it('is empty when nothing was due', () => {
    expect(progressIn([], { start: '2026-12-01', end: '2026-12-02' }, '2026-12-09', none)).toEqual({
      tasks: [],
      total: null,
    });
  });

  it('averages per week or month when there are too many results for one chart', () => {
    const chart = (count: number) => {
      const today = addDays('2026-12-01', count);
      const { settled } = resultsIn(
        task(daily, 1),
        { start: '2026-12-01', end: today },
        today,
        lookup({ '2026-12-07': 7 }),
      );
      return chartBars(settled);
    };
    expect(chart(31)).toMatchObject({ size: 'result', bars: { length: 31 } });
    const weeks = chart(90);
    expect(weeks.size).toBe('week');
    expect(weeks.bars[1]).toMatchObject({ start: '2026-12-07', end: '2026-12-13', ratio: 1 });
    expect(barLabel(weeks.bars[1])).toBe('7 Dec to 13 Dec');
    const months = chart(365);
    expect(months).toMatchObject({ size: 'month', bars: { length: 12 } });
    expect(barLabel(months.bars[0])).toBe('Dec 2026');
  });
});
