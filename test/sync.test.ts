import { DatabaseSync } from 'node:sqlite';

import { beforeEach, describe, expect, it } from 'vitest';

import {
  Repository,
  type LabelRecord,
  type LogRecord,
  type TaskRecord,
} from '../src/data/repository';
import type { Task } from '../src/domain/tasks';
import { sync, type Page, type SyncBackend } from '../src/sync/sync';

const task: Task = {
  id: 't1',
  title: 'Read',
  unit: 'minutes',
  labels: ['Evening', 'Books'],
  versions: [{ from: '2026-01-01', recurrence: { type: 'weekly', days: [2, 5] }, target: 15 }],
  reminderTime: '20:00',
  archivedOn: null,
};

let clock = 0;

function device(db = new DatabaseSync(':memory:')): Repository {
  return new Repository(
    {
      exec: (sql) => db.exec(sql),
      run: (sql, params) => void db.prepare(sql).run(...params),
      all: <T>(sql: string, params: (string | number | null)[]) =>
        db.prepare(sql).all(...params) as T[],
    },
    () => clock,
  );
}

/** Follows the same rules as the Supabase migration. */
class FakeServer implements SyncBackend {
  private seq = 0;
  private tasks = new Map<string, { row: TaskRecord; seq: number }>();
  private logs = new Map<string, { row: LogRecord; seq: number }>();
  private labels = new Map<string, { row: LabelRecord; seq: number }>();
  beforePushReturns = () => {};

  private page<T>(table: Map<string, { row: T; seq: number }>, cursor: number): Page<T> {
    const found = [...table.values()]
      .filter((e) => e.seq > cursor)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, 2);
    return { rows: found.map((e) => e.row), cursor: found.at(-1)?.seq ?? cursor };
  }
  private store<T extends { updatedAt: number }>(
    table: Map<string, { row: T; seq: number }>,
    key: string,
    row: T,
  ) {
    const old = table.get(key);
    if (!old || row.updatedAt >= old.row.updatedAt) table.set(key, { row, seq: ++this.seq });
  }

  pullTasks = async (cursor: number) => this.page(this.tasks, cursor);
  pullLogs = async (cursor: number) => this.page(this.logs, cursor);
  pullLabels = async (cursor: number) => this.page(this.labels, cursor);
  pushLabels = async (rows: LabelRecord[]) => {
    rows.forEach((r) => this.store(this.labels, r.name, r));
  };
  pushTasks = async (rows: TaskRecord[]) => {
    rows.forEach((r) => this.store(this.tasks, r.id, r));
    this.beforePushReturns();
  };
  pushLogs = async (rows: LogRecord[]) => {
    rows.forEach((r) => this.store(this.logs, `${r.taskId}|${r.day}`, r));
  };
}

const amounts = (repo: Repository) => Object.fromEntries(repo.logs().map((l) => [l.day, l.amount]));

describe('sync', () => {
  let phone: Repository;
  let tablet: Repository;
  let server: FakeServer;

  beforeEach(() => {
    clock = 1000;
    phone = device();
    tablet = device();
    server = new FakeServer();
  });

  it('copies tasks and logs to another device, page by page', async () => {
    phone.saveTask(task);
    for (let d = 1; d <= 5; d++) phone.setAmount('t1', `2026-01-0${d}`, d);
    await sync(phone, server);
    await sync(tablet, server);
    expect(tablet.tasks()).toEqual(phone.tasks());
    expect(amounts(tablet)).toEqual(amounts(phone));
    expect(phone.dirtyTasks()).toEqual([]);
    expect(phone.dirtyLogs()).toEqual([]);
  });

  it('adds labels to a database from an older version and fetches missed ones', async () => {
    phone.saveTask(task);
    await sync(phone, server);
    const old = new DatabaseSync(':memory:');
    old.exec(`
      CREATE TABLE tasks (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, unit TEXT NOT NULL, versions TEXT NOT NULL,
        reminder_time TEXT, archived_on TEXT, deleted INTEGER NOT NULL,
        updated_at INTEGER NOT NULL, dirty INTEGER NOT NULL
      );
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO meta VALUES ('tasksCursor', '1');
      INSERT INTO tasks VALUES ('t1', 'Read', 'minutes', '[]', NULL, NULL, 0, 1000, 0);
      INSERT INTO tasks VALUES ('t2', 'Mine', '', '[]', NULL, NULL, 0, 1000, 1);
    `);
    const upgraded = device(old);
    expect(upgraded.tasks().map((t) => t.labels)).toEqual([[], []]);
    await sync(upgraded, server);
    expect(upgraded.tasks().map((t) => [t.title, t.labels])).toEqual([
      ['Mine', []],
      ['Read', ['Evening', 'Books']],
    ]);
    // Opening it again changes nothing.
    expect(device(old).tasks()).toHaveLength(2);
  });

  it('keeps the newest edit whichever device syncs first', async () => {
    phone.saveTask(task);
    await sync(phone, server);
    await sync(tablet, server);
    clock = 2000;
    phone.setAmount('t1', '2026-01-02', 5);
    clock = 3000;
    tablet.setAmount('t1', '2026-01-02', 20);
    await sync(tablet, server);
    await sync(phone, server);
    await sync(tablet, server);
    expect(amounts(phone)).toEqual({ '2026-01-02': 20 });
    expect(amounts(tablet)).toEqual({ '2026-01-02': 20 });
  });

  it('agrees on one value when two edits have the same time', async () => {
    phone.saveTask(task);
    await sync(phone, server);
    await sync(tablet, server);
    phone.setAmount('t1', '2026-01-02', 5);
    tablet.setAmount('t1', '2026-01-02', 20);
    await sync(tablet, server);
    await sync(phone, server);
    await sync(tablet, server);
    expect(amounts(phone)).toEqual(amounts(tablet));
  });

  it('copies label colors, and the newest pick wins', async () => {
    phone.setLabelColor('Books', 'red');
    phone.setLabelColor('Evening', 'blue');
    await sync(phone, server);
    clock = 2000;
    tablet.setLabelColor('Books', 'green');
    await sync(tablet, server);
    await sync(phone, server);
    const colors = { Books: 'green', Evening: 'blue' };
    expect(Object.fromEntries(phone.labelColors())).toEqual(colors);
    expect(Object.fromEntries(tablet.labelColors())).toEqual(colors);
    expect(phone.dirtyLabels()).toEqual([]);
    phone.clear();
    expect(phone.labelColors().size).toBe(0);
  });

  it('removes deleted tasks everywhere', async () => {
    phone.saveTask(task);
    await sync(phone, server);
    await sync(tablet, server);
    tablet.saveTask(task, true);
    await sync(tablet, server);
    await sync(phone, server);
    expect(phone.tasks()).toEqual([]);
  });

  it('sends an edit made during an upload on the next sync', async () => {
    phone.saveTask(task);
    server.beforePushReturns = () => {
      server.beforePushReturns = () => {};
      phone.saveTask({ ...task, title: 'Read more' });
    };
    await sync(phone, server);
    expect(phone.dirtyTasks()).toHaveLength(1);
    await sync(phone, server);
    await sync(tablet, server);
    expect(tablet.tasks()[0].title).toBe('Read more');
  });
});
