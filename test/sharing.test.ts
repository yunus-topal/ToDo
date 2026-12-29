import { describe, expect, it } from 'vitest';

import {
  compareResults,
  findCode,
  formatCode,
  importDraft,
  readParticipants,
  readPreview,
  readRecurrence,
  shareMessage,
} from '../src/domain/sharing';
import { newVersions } from '../src/domain/tasks';

describe('codes', () => {
  it('finds a code that was typed or pasted with the whole message', () => {
    const code = 'AB0DE1234Z';
    expect(formatCode(code)).toBe('AB0DE-1234Z');
    expect(findCode(' ab0de-1234z ')).toBe(code);
    expect(findCode('ABODE 1234Z')).toBe(code);
    expect(findCode(shareMessage(['Read "Dune"', 'Gym'], code))).toBe(code);
    expect(findCode(shareMessage(['12345-67890'], code))).not.toBeNull();
    expect(findCode('hello')).toBeNull();
    expect(findCode('ABCDE-1234')).toBeNull();
    expect(findCode('ABCDE-1234U')).toBeNull();
  });
});

const weekly = { type: 'period', unit: 'week', every: 1, anchor: '2026-12-01' } as const;
const daily = { type: 'interval', every: 1, anchor: '2026-12-01' } as const;

describe('importing', () => {
  const shared = { title: 'Gym', unit: 'visits', recurrence: weekly, target: 5 };

  it('reads a share and starts the copy now', () => {
    const preview = readPreview({ name: 'Ann', compare: true, tasks: [shared] })!;
    expect(preview.tasks).toEqual([shared]);
    const draft = importDraft(preview.tasks[0], '2026-12-30');
    expect(draft).toMatchObject({ title: 'Gym', labels: [], reminderTime: null });
    expect(newVersions(draft)[0].from).toBe('2026-12-28');
  });

  it('moves a one-off task from the past to today', () => {
    const once = { ...shared, recurrence: { type: 'once', date: '2026-12-01' } as const };
    expect(importDraft(once, '2026-12-30').recurrence).toEqual({
      type: 'once',
      date: '2026-12-30',
    });
  });

  it.each([
    { type: 'interval', every: 0, anchor: '2026-12-01' },
    { type: 'interval', every: 1, anchor: '2026-13-01' },
    { type: 'interval', every: 1 },
    { type: 'weekly', days: [] },
    { type: 'weekly', days: [7] },
    { type: 'monthly', days: ['1'] },
    { type: 'period', unit: 'year', every: 1, anchor: '2026-12-01' },
    { type: 'period', unit: 'day', every: 0.5, anchor: '2026-12-01' },
    { type: 'hourly' },
    null,
  ])('refuses a broken rule: %j', (recurrence) => {
    expect(readRecurrence(recurrence)).toBeNull();
    expect(readPreview({ name: 'Ann', tasks: [{ ...shared, recurrence }] })).toBeNull();
  });

  it('refuses broken targets and titles', () => {
    for (const patch of [
      { target: 0 },
      { target: '5' },
      { target: -1 },
      { title: '' },
      { unit: 3 },
    ]) {
      expect(readPreview({ name: 'Ann', tasks: [{ ...shared, ...patch }] })).toBeNull();
    }
    expect(readPreview({ name: 'Ann', tasks: [] })).toBeNull();
    expect(readPreview('x')).toBeNull();
  });
});

describe('comparing', () => {
  const row = (person: number, item: number, target: number, logs: object, patch = {}) => ({
    person,
    name: ['', 'Ann', 'Bob'][person],
    me: person === 2,
    item,
    title: ['Read', 'Run'][item],
    unit: '',
    versions: [{ from: '2026-12-01', recurrence: daily, target }],
    archivedOn: null,
    logs,
    ...patch,
  });
  const range = { start: '2026-12-10', end: '2026-12-11' };

  it('scores everyone by their own target, best first', () => {
    const participants = readParticipants([
      row(1, 0, 10, { '2026-12-10': 5 }),
      row(2, 0, 20, { '2026-12-10': 20, '2026-12-11': 20 }),
      row(1, 1, 1, { '2026-12-10': 1, '2026-12-11': 1 }),
    ]);
    const { people, tasks } = compareResults(participants, range, '2026-12-20');
    expect(tasks.map((t) => [t.title, t.people.map((p) => [p.name, p.summary?.average])])).toEqual([
      [
        'Read',
        [
          ['Bob', 1],
          ['Ann', 0.25],
        ],
      ],
      ['Run', [['Ann', 1]]],
    ]);
    expect(people.map((p) => [p.name, p.me, p.summary?.average, p.summary?.count])).toEqual([
      ['Bob', true, 1, 2],
      ['Ann', false, 0.625, 4],
    ]);
  });

  it('shows someone without results yet last', () => {
    const late = [{ from: '2026-12-15', recurrence: daily, target: 1 }];
    const { people } = compareResults(
      readParticipants([row(1, 0, 1, {}, { versions: late }), row(2, 0, 1, {})]),
      range,
      '2026-12-20',
    );
    expect(people.map((p) => [p.name, p.summary?.average])).toEqual([
      ['Bob', 0],
      ['Ann', undefined],
    ]);
  });

  it('skips rows that are broken and keeps the rest', () => {
    const rows = [
      row(1, 0, 1, {}, { versions: [{ from: 'x', recurrence: daily, target: 1 }] }),
      row(1, 0, 1, {}, { versions: [] }),
      row(2, 0, 1, { '2026-12-10': 'many', nonsense: 4, '2026-12-11': 2 }),
    ];
    expect(readParticipants(rows).map((p) => [p.name, p.logs])).toEqual([
      ['Bob', { '2026-12-11': 2 }],
    ]);
    expect(readParticipants(null)).toEqual([]);
  });
});
