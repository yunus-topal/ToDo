import type { LogRecord, Repository, TaskRecord } from '../data/repository';

export type Page<T> = { rows: T[]; cursor: number };

/** Everything the app asks of a server. Another host only has to implement this. */
export type SyncBackend = {
  /** Rows the server stored after `cursor`, oldest first. An empty page means there are no more. */
  pullTasks(cursor: number): Promise<Page<TaskRecord>>;
  pullLogs(cursor: number): Promise<Page<LogRecord>>;
  /** Must keep the stored row when its `updatedAt` is newer than the pushed one. */
  pushTasks(rows: TaskRecord[]): Promise<void>;
  pushLogs(rows: LogRecord[]): Promise<void>;
};

const BATCH = 500;

export async function sync(repo: Repository, backend: SyncBackend): Promise<void> {
  await pullAll(
    repo,
    'tasksCursor',
    (c) => backend.pullTasks(c),
    (rows) => repo.applyRemote(rows, []),
  );
  await pullAll(
    repo,
    'logsCursor',
    (c) => backend.pullLogs(c),
    (rows) => repo.applyRemote([], rows),
  );

  // Tasks go first because the server rejects a log whose task it doesn't know.
  const tasks = repo.dirtyTasks();
  const logs = repo.dirtyLogs();
  for (let i = 0; i < tasks.length; i += BATCH) {
    const batch = tasks.slice(i, i + BATCH);
    await backend.pushTasks(batch);
    repo.markSynced(batch, []);
  }
  for (let i = 0; i < logs.length; i += BATCH) {
    const batch = logs.slice(i, i + BATCH);
    await backend.pushLogs(batch);
    repo.markSynced([], batch);
  }
}

async function pullAll<T>(
  repo: Repository,
  key: string,
  pull: (cursor: number) => Promise<Page<T>>,
  apply: (rows: T[]) => void,
): Promise<void> {
  for (;;) {
    const page = await pull(Number(repo.getMeta(key) ?? 0));
    if (page.rows.length === 0) return;
    apply(page.rows);
    repo.setMeta(key, String(page.cursor));
  }
}
