import type { LabelRecord, LogRecord, Repository, TaskRecord } from '../data/repository';

export type Page<T> = { rows: T[]; cursor: number };

/** Everything the app asks of a server. Another host only has to implement this. */
export type SyncBackend = {
  /** Rows the server stored after `cursor`, oldest first. An empty page means there are no more. */
  pullTasks(cursor: number): Promise<Page<TaskRecord>>;
  pullLogs(cursor: number): Promise<Page<LogRecord>>;
  pullLabels(cursor: number): Promise<Page<LabelRecord>>;
  /** Must keep the stored row when its `updatedAt` is newer than the pushed one. */
  pushTasks(rows: TaskRecord[]): Promise<void>;
  pushLogs(rows: LogRecord[]): Promise<void>;
  pushLabels(rows: LabelRecord[]): Promise<void>;
};

const BATCH = 500;

export async function sync(repo: Repository, backend: SyncBackend): Promise<void> {
  await pullAll(
    repo,
    'tasksCursor',
    (c) => backend.pullTasks(c),
    (tasks) => repo.applyRemote({ tasks }),
  );
  await pullAll(
    repo,
    'logsCursor',
    (c) => backend.pullLogs(c),
    (logs) => repo.applyRemote({ logs }),
  );
  await pullAll(
    repo,
    'labelsCursor',
    (c) => backend.pullLabels(c),
    (labels) => repo.applyRemote({ labels }),
  );

  // Tasks go first because the server rejects a log whose task it doesn't know.
  await pushAll(
    repo.dirtyTasks(),
    (rows) => backend.pushTasks(rows),
    (tasks) => repo.markSynced({ tasks }),
  );
  await pushAll(
    repo.dirtyLogs(),
    (rows) => backend.pushLogs(rows),
    (logs) => repo.markSynced({ logs }),
  );
  await pushAll(
    repo.dirtyLabels(),
    (rows) => backend.pushLabels(rows),
    (labels) => repo.markSynced({ labels }),
  );
}

async function pushAll<T>(
  rows: T[],
  push: (batch: T[]) => Promise<void>,
  done: (batch: T[]) => void,
): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await push(batch);
    done(batch);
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
