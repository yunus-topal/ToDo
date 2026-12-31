import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Task } from '../src/domain/tasks';

const phone = vi.hoisted(() => ({ reminders: [] as unknown[] }));

vi.mock('react-native', () => ({
  AppRegistry: { registerHeadlessTask: () => {} },
  AppState: { addEventListener: () => {} },
  NativeModules: {},
  Platform: { OS: 'web' },
  StyleSheet: { create: (s: unknown) => s },
  useColorScheme: () => 'light',
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('expo-sqlite', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  return {
    openDatabaseSync: () => {
      const db = new DatabaseSync(':memory:');
      return {
        execSync: (sql: string) => db.exec(sql),
        runSync: (sql: string, params: string[]) => db.prepare(sql).run(...params),
        getAllSync: (sql: string, params: string[]) => db.prepare(sql).all(...params),
      };
    },
  };
});
vi.mock('expo-linking', () => ({}));
vi.mock('../src/sync/supabase', () => ({ supabase: null }));
vi.mock('../src/reminders/notifications', () => ({
  syncReminders: async (reminders: unknown[]) => {
    phone.reminders = reminders;
  },
}));

const { repository } = await import('../src/data/database');
const { handleWidget } = await import('../src/widget/handler');
const { TAP_TASK } = await import('../src/widget/TodayWidget');

const base = { unit: '', labels: [], reminderTime: '23:59', archivedOn: null };
const gym: Task = {
  ...base,
  id: 'gym',
  title: 'Gym',
  unit: 'visits',
  versions: [
    {
      from: '2026-12-21',
      recurrence: { type: 'period', unit: 'week', every: 1, anchor: '2026-12-21' },
      target: 2,
    },
  ],
};
const plants: Task = {
  ...base,
  id: 'plants',
  title: 'Water plants',
  versions: [
    {
      from: '2026-12-21',
      recurrence: { type: 'interval', every: 1, anchor: '2026-12-21' },
      target: null,
    },
  ],
};

type Element = { type: unknown; props: Record<string, unknown> };

/** Every text on the widget, with its components expanded. */
function texts(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(texts);
  if (!node || typeof node !== 'object') return [];
  const { type, props } = node as Element;
  if (typeof props.text === 'string') return props.text ? [props.text] : [];
  const isPrimitive = typeof type === 'function' && 'convertProps' in type;
  return texts(isPrimitive ? props.children : (type as (p: unknown) => unknown)(props));
}

async function send(action: 'WIDGET_UPDATE' | 'WIDGET_CLICK', taskId?: string, day?: string) {
  let drawn: unknown;
  await handleWidget({
    widgetAction: action,
    clickAction: action === 'WIDGET_CLICK' ? TAP_TASK : undefined,
    clickActionData: { taskId, day },
    renderWidget: (widget: unknown) => (drawn = (widget as { light: unknown }).light),
    widgetInfo: {} as never,
  });
  return texts(drawn);
}

describe('widget', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 25, 12), toFake: ['Date'] });
    repository.clear();
    repository.saveTask(gym);
    repository.saveTask(plants);
  });

  it('shows the tasks of the day', async () => {
    expect(await send('WIDGET_UPDATE')).toEqual([
      'Fri 25 Dec',
      '0 of 2 done',
      'Gym',
      '0%',
      '0 of 2 visits, 2 days left',
      '+1',
      'Water plants',
    ]);
  });

  it('adds 1 to a period task on every tap, past its target too', async () => {
    await send('WIDGET_CLICK', 'gym', '2026-12-25');
    await send('WIDGET_CLICK', 'gym', '2026-12-25');
    const shown = await send('WIDGET_CLICK', 'gym', '2026-12-25');
    expect(shown).toEqual(expect.arrayContaining(['150%', '3 of 2 visits, 2 days left']));
    expect(repository.logs()).toMatchObject([{ taskId: 'gym', day: '2026-12-25', amount: 3 }]);
  });

  it('ticks and unticks a task, and updates its reminder', async () => {
    await send('WIDGET_UPDATE');
    const before = phone.reminders.length;
    expect(await send('WIDGET_CLICK', 'plants', '2026-12-25')).toContain('1 of 2 done');
    expect(phone.reminders.length).toBeLessThan(before);
    expect(await send('WIDGET_CLICK', 'plants', '2026-12-25')).toContain('0 of 2 done');
  });

  it('logs on the day it was showing when tapped just after midnight', async () => {
    vi.setSystemTime(new Date(2026, 11, 26, 0, 10));
    expect((await send('WIDGET_CLICK', 'plants', '2026-12-25'))[0]).toBe('Sat 26 Dec');
    expect(repository.logs()).toMatchObject([{ day: '2026-12-25', amount: 1 }]);
  });

  it('ignores a tap on a task that was deleted elsewhere', async () => {
    repository.saveTask(gym, true);
    expect(await send('WIDGET_CLICK', 'gym', '2026-12-25')).not.toContain('Gym');
    expect(repository.logs()).toEqual([]);
  });
});
