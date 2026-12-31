import 'expo-sqlite/localStorage/install';
import './webCrypto';

import { createClient } from '@supabase/supabase-js';

import type { LabelRecord, LogRecord, TaskRecord } from '../data/repository';
import type { SyncBackend } from './sync';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** null when the build has no Supabase settings. The app then keeps everything on the phone. */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: { storage: localStorage, detectSessionInUrl: false, flowType: 'pkce' },
      })
    : null;

const PAGE = 500;

type TaskRow = {
  id: string;
  title: string;
  unit: string;
  labels: string[];
  versions: TaskRecord['versions'];
  reminder_time: string | null;
  archived_on: string | null;
  deleted: boolean;
  updated_at: number;
  server_seq: number;
};
type LogRow = {
  task_id: string;
  day: string;
  amount: number;
  updated_at: number;
  server_seq: number;
};
type LabelRow = { name: string; color: string; updated_at: number; server_seq: number };

export function supabaseBackend(client: NonNullable<typeof supabase>): SyncBackend {
  async function pull<T extends { server_seq: number }>(table: string, cursor: number) {
    const { data, error } = await client
      .from(table)
      .select('*')
      .gt('server_seq', cursor)
      .order('server_seq')
      .limit(PAGE);
    if (error) throw new Error(error.message);
    const rows = data as T[];
    return { rows, cursor: rows.at(-1)?.server_seq ?? cursor };
  }

  async function push(table: string, rows: object[], onConflict: string) {
    const { error } = await client.from(table).upsert(rows, { onConflict });
    if (error) throw new Error(error.message);
  }

  return {
    async pullTasks(cursor) {
      const page = await pull<TaskRow>('tasks', cursor);
      return {
        cursor: page.cursor,
        rows: page.rows.map((r) => ({
          id: r.id,
          title: r.title,
          unit: r.unit,
          labels: r.labels,
          versions: r.versions,
          reminderTime: r.reminder_time,
          archivedOn: r.archived_on,
          deleted: r.deleted,
          updatedAt: r.updated_at,
        })),
      };
    },
    async pullLogs(cursor) {
      const page = await pull<LogRow>('logs', cursor);
      return {
        cursor: page.cursor,
        rows: page.rows.map((r) => ({
          taskId: r.task_id,
          day: r.day,
          amount: r.amount,
          updatedAt: r.updated_at,
        })),
      };
    },
    async pullLabels(cursor) {
      const page = await pull<LabelRow>('labels', cursor);
      return {
        cursor: page.cursor,
        rows: page.rows.map((r) => ({ name: r.name, color: r.color, updatedAt: r.updated_at })),
      };
    },
    pushTasks: (rows: TaskRecord[]) =>
      push(
        'tasks',
        rows.map((t) => ({
          id: t.id,
          title: t.title,
          unit: t.unit,
          labels: t.labels,
          versions: t.versions,
          reminder_time: t.reminderTime,
          archived_on: t.archivedOn,
          deleted: t.deleted,
          updated_at: t.updatedAt,
        })),
        'id',
      ),
    pushLogs: (rows: LogRecord[]) =>
      push(
        'logs',
        rows.map((l) => ({
          task_id: l.taskId,
          day: l.day,
          amount: l.amount,
          updated_at: l.updatedAt,
        })),
        'task_id,day',
      ),
    pushLabels: (rows: LabelRecord[]) =>
      push(
        'labels',
        rows.map((l) => ({ name: l.name, color: l.color, updated_at: l.updatedAt })),
        'user_id,name',
      ),
  };
}
