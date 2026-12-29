import type { Day } from '../domain/dates';
import type { Task } from '../domain/tasks';

type Param = string | number | null;

/** The part of a SQLite connection the app needs. Tests pass Node's built-in SQLite. */
export type Db = {
  exec(sql: string): void;
  run(sql: string, params: Param[]): void;
  all<T>(sql: string, params: Param[]): T[];
};

/** A task as it is synced. `deleted` rows stay behind so other devices learn of the deletion. */
export type TaskRecord = Task & { deleted: boolean; updatedAt: number };
export type LogRecord = { taskId: string; day: Day; amount: number; updatedAt: number };

export type LabelRecord = { name: string; color: string; updatedAt: number };
export type Records = { tasks: TaskRecord[]; logs: LogRecord[]; labels: LabelRecord[] };
type Table = keyof Records;

type TaskRow = {
  id: string;
  title: string;
  unit: string;
  labels: string;
  versions: string;
  reminder_time: string | null;
  archived_on: string | null;
  deleted: number;
  updated_at: number;
};
type LogRow = { task_id: string; day: string; amount: number; updated_at: number };
type LabelRow = { name: string; color: string; updated_at: number };

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    unit TEXT NOT NULL,
    versions TEXT NOT NULL,
    reminder_time TEXT,
    archived_on TEXT,
    deleted INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    dirty INTEGER NOT NULL,
    labels TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS logs (
    task_id TEXT NOT NULL,
    day TEXT NOT NULL,
    amount REAL NOT NULL,
    updated_at INTEGER NOT NULL,
    dirty INTEGER NOT NULL,
    PRIMARY KEY (task_id, day)
  );
  CREATE TABLE IF NOT EXISTS labels (
    name TEXT PRIMARY KEY,
    color TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    dirty INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

const toTask = (r: TaskRow): TaskRecord => ({
  id: r.id,
  title: r.title,
  unit: r.unit,
  labels: JSON.parse(r.labels),
  versions: JSON.parse(r.versions),
  reminderTime: r.reminder_time,
  archivedOn: r.archived_on,
  deleted: r.deleted === 1,
  updatedAt: r.updated_at,
});

const toLog = (r: LogRow): LogRecord => ({
  taskId: r.task_id,
  day: r.day,
  amount: r.amount,
  updatedAt: r.updated_at,
});

const toLabel = (r: LabelRow): LabelRecord => ({
  name: r.name,
  color: r.color,
  updatedAt: r.updated_at,
});

export class Repository {
  constructor(
    private db: Db,
    private now: () => number = Date.now,
  ) {
    db.exec(SCHEMA);
    this.addMissingLabels();
  }

  /** Databases made before version 1.3 have no labels. */
  private addMissingLabels(): void {
    const columns = this.db.all<{ name: string }>('PRAGMA table_info(tasks)', []);
    if (columns.some((c) => c.name === 'labels')) return;
    this.transaction(() => {
      this.db.exec("ALTER TABLE tasks ADD COLUMN labels TEXT NOT NULL DEFAULT '[]'");
      // Fetch every task again, in case another device already added labels.
      this.db.run("DELETE FROM meta WHERE key = 'tasksCursor'", []);
    });
  }

  tasks(): Task[] {
    return this.db
      .all<TaskRow>('SELECT * FROM tasks WHERE deleted = 0 ORDER BY title COLLATE NOCASE, id', [])
      .map(toTask);
  }

  logs(): LogRecord[] {
    return this.db.all<LogRow>('SELECT * FROM logs', []).map(toLog);
  }

  labelColors(): Map<string, string> {
    const rows = this.db.all<LabelRow>('SELECT * FROM labels', []);
    return new Map(rows.map((r) => [r.name, r.color]));
  }

  setLabelColor(name: string, color: string): void {
    this.writeLabel({ name, color, updatedAt: this.stamp('labels', 'name = ?', [name]) }, true);
  }

  saveTask(task: Task, deleted = false): void {
    this.writeTask({ ...task, deleted, updatedAt: this.stamp('tasks', 'id = ?', [task.id]) }, true);
  }

  setAmount(taskId: string, day: Day, amount: number): void {
    const updatedAt = this.stamp('logs', 'task_id = ? AND day = ?', [taskId, day]);
    this.writeLog({ taskId, day, amount, updatedAt }, true);
  }

  dirtyTasks(): TaskRecord[] {
    return this.db.all<TaskRow>('SELECT * FROM tasks WHERE dirty = 1', []).map(toTask);
  }

  dirtyLogs(): LogRecord[] {
    return this.db.all<LogRow>('SELECT * FROM logs WHERE dirty = 1', []).map(toLog);
  }

  dirtyLabels(): LabelRecord[] {
    return this.db.all<LabelRow>('SELECT * FROM labels WHERE dirty = 1', []).map(toLabel);
  }

  /** Rows edited again while they were being uploaded stay dirty. */
  markSynced({ tasks = [], logs = [], labels = [] }: Partial<Records>): void {
    const clean = (table: Table, where: string, key: Param[], updatedAt: number) =>
      this.db.run(`UPDATE ${table} SET dirty = 0 WHERE ${where} AND updated_at = ?`, [
        ...key,
        updatedAt,
      ]);
    this.transaction(() => {
      for (const t of tasks) clean('tasks', 'id = ?', [t.id], t.updatedAt);
      for (const l of logs) {
        clean('logs', 'task_id = ? AND day = ?', [l.taskId, l.day], l.updatedAt);
      }
      for (const l of labels) clean('labels', 'name = ?', [l.name], l.updatedAt);
    });
  }

  /**
   * Takes rows from the server unless this device has a newer edit. The server wins a tie, so that
   * devices can't end up disagreeing.
   */
  applyRemote({ tasks = [], logs = [], labels = [] }: Partial<Records>): void {
    this.transaction(() => {
      for (const t of tasks) {
        if (t.updatedAt >= this.updatedAt('tasks', 'id = ?', [t.id])) this.writeTask(t, false);
      }
      for (const l of logs) {
        const known = this.updatedAt('logs', 'task_id = ? AND day = ?', [l.taskId, l.day]);
        if (l.updatedAt >= known) this.writeLog(l, false);
      }
      for (const l of labels) {
        const known = this.updatedAt('labels', 'name = ?', [l.name]);
        if (l.updatedAt >= known) this.writeLabel(l, false);
      }
    });
  }

  getMeta(key: string): string | null {
    const rows = this.db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return rows[0]?.value ?? null;
  }

  setMeta(key: string, value: string): void {
    this.db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
  }

  clear(): void {
    this.transaction(() =>
      this.db.exec('DELETE FROM tasks; DELETE FROM logs; DELETE FROM labels; DELETE FROM meta;'),
    );
  }

  private transaction(work: () => void): void {
    this.db.exec('BEGIN');
    try {
      work();
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private updatedAt(table: Table, where: string, params: Param[]): number {
    const sql = `SELECT updated_at FROM ${table} WHERE ${where}`;
    return this.db.all<{ updated_at: number }>(sql, params)[0]?.updated_at ?? 0;
  }

  /** Always later than the row's last edit, even if another device's clock runs ahead. */
  private stamp(table: Table, where: string, params: Param[]): number {
    return Math.max(this.now(), this.updatedAt(table, where, params) + 1);
  }

  private writeTask(t: TaskRecord, dirty: boolean): void {
    const sql = `
      INSERT OR REPLACE INTO tasks
        (id, title, unit, versions, reminder_time, archived_on, deleted, updated_at, dirty, labels)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    this.db.run(sql, [
      t.id,
      t.title,
      t.unit,
      JSON.stringify(t.versions),
      t.reminderTime,
      t.archivedOn,
      t.deleted ? 1 : 0,
      t.updatedAt,
      dirty ? 1 : 0,
      JSON.stringify(t.labels),
    ]);
  }

  private writeLog(l: LogRecord, dirty: boolean): void {
    this.db.run('INSERT OR REPLACE INTO logs VALUES (?, ?, ?, ?, ?)', [
      l.taskId,
      l.day,
      l.amount,
      l.updatedAt,
      dirty ? 1 : 0,
    ]);
  }

  private writeLabel(l: LabelRecord, dirty: boolean): void {
    this.db.run('INSERT OR REPLACE INTO labels VALUES (?, ?, ?, ?)', [
      l.name,
      l.color,
      l.updatedAt,
      dirty ? 1 : 0,
    ]);
  }
}
