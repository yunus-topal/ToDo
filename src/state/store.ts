import { randomUUID } from 'expo-crypto';
import { addEventListener, clearInitialURL, getLinkingURL } from 'expo-linking';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { repository } from '../data/database';
import { readAuthLink } from '../domain/authLink';
import { atTime, toDay, type Day } from '../domain/dates';
import type { LabelColor, LabelColors } from '../domain/labels';
import {
  editVersions,
  newVersions,
  restoredVersions,
  tappedAmount,
  upcomingReminders,
  type AmountLookup,
  type DueTask,
  type Task,
  type TaskDraft,
} from '../domain/tasks';
import { syncReminders } from '../reminders/notifications';
import { supabase, supabaseBackend } from '../sync/supabase';
import { sync } from '../sync/sync';
import { updateWidget } from '../widget/update';

export type SyncStatus = 'idle' | 'syncing' | 'failed';

type State = {
  today: Day;
  tasks: Task[];
  amountOf: AmountLookup;
  labelColors: LabelColors;
  /** Email of the signed-in account, or null. */
  account: string | null;
  syncStatus: SyncStatus;
  /** What came of opening a confirmation link, when that needs explaining. */
  linkMessage: string | null;
};

function readData(): Pick<State, 'today' | 'tasks' | 'amountOf' | 'labelColors'> {
  const amounts = new Map(repository.logs().map((l) => [`${l.taskId}|${l.day}`, l.amount]));
  return {
    today: toDay(new Date()),
    tasks: repository.tasks(),
    labelColors: repository.labelColors(),
    amountOf: (taskId, day) => amounts.get(`${taskId}|${day}`) ?? 0,
  };
}

let state: State = { ...readData(), account: null, syncStatus: 'idle', linkMessage: null };
const listeners = new Set<() => void>();

function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((notify) => notify());
}

export function useAppState(): State {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

/** Resolves once the reminders and the widget match the new state. */
let outsideUpdates: Promise<unknown> = Promise.resolve();

export function refresh() {
  update(readData());
  const now = Date.now();
  const reminders = upcomingReminders(
    state.tasks,
    state.amountOf,
    (day, time) => atTime(day, time).getTime() > now,
    state.today,
  );
  outsideUpdates = Promise.all([syncReminders(reminders), updateWidget(state)]);
}

/** Android may stop the app right after a widget tap is handled, so that code waits for this. */
export function outsideUpdatesDone(): Promise<unknown> {
  return outsideUpdates;
}

export function getAppState(): State {
  return state;
}

// ---- Editing ----

function changed() {
  refresh();
  scheduleSync();
}

export function createTask(draft: TaskDraft) {
  createTasks([draft]);
}

/** Returns the ids of the new tasks. */
export function createTasks(drafts: TaskDraft[]): string[] {
  const ids = drafts.map(addTask);
  changed();
  return ids;
}

function addTask(draft: TaskDraft): string {
  const id = randomUUID();
  repository.saveTask({
    id,
    title: draft.title,
    unit: draft.unit,
    labels: draft.labels,
    versions: newVersions(draft),
    reminderTime: draft.reminderTime,
    archivedOn: null,
  });
  return id;
}

export function editTask(task: Task, draft: TaskDraft) {
  repository.saveTask({
    ...task,
    title: draft.title,
    unit: draft.unit,
    labels: draft.labels,
    versions: editVersions(task, draft, state.today),
    reminderTime: draft.reminderTime,
  });
  changed();
}

export function setArchived(task: Task, archived: boolean) {
  repository.saveTask(
    archived
      ? { ...task, archivedOn: state.today }
      : { ...task, versions: restoredVersions(task, state.today), archivedOn: null },
  );
  changed();
}

export function deleteTask(task: Task) {
  repository.saveTask(task, true);
  changed();
}

/** Applies to every task with the label. */
export function setLabelColors(colors: Record<string, LabelColor>) {
  for (const [label, color] of Object.entries(colors)) repository.setLabelColor(label, color);
  changed();
}

export function setAmount(task: Task, day: Day, amount: number) {
  repository.setAmount(task.id, day, amount);
  changed();
}

/** Ticks or unticks a task, or adds 1 to it. */
export function tapTask(item: DueTask) {
  const { task, day } = item;
  setAmount(task, day, tappedAmount(item, state.amountOf(task.id, day)));
}

/** The name other people see when sharing. Empty until the user has entered one. */
export function getDisplayName(): string {
  return repository.getMeta('displayName') ?? '';
}

export function saveDisplayName(name: string) {
  repository.setMeta('displayName', name);
}

// ---- Account and sync ----

let syncTimer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<boolean> | null = null;

function scheduleSync() {
  if (!state.account) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void syncNow(), 1500);
}

/** Returns whether everything on this phone is now stored on the server. */
export async function syncNow(): Promise<boolean> {
  // Wait for a sync in progress, then run again: it may have missed the latest edit.
  while (running) await running;
  running = runSync();
  try {
    return await running;
  } finally {
    running = null;
  }
}

async function runSync(): Promise<boolean> {
  if (!supabase || !state.account) return false;
  update({ syncStatus: 'syncing' });
  try {
    await sync(repository, supabaseBackend(supabase));
    refresh();
    update({ syncStatus: 'idle' });
    return true;
  } catch (error) {
    console.warn('Sync failed', error);
    update({ syncStatus: 'failed' });
    return false;
  }
}

/** Resolves to a message for the user, or null when signed in. */
export async function signIn(email: string, password: string): Promise<string | null> {
  if (!supabase) return 'This build has no sync settings.';
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error?.message ?? null;
}

export async function signUp(email: string, password: string): Promise<string | null> {
  if (!supabase) return 'This build has no sync settings.';
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: 'todo://account' },
  });
  if (error) return error.message;
  return data.session
    ? null
    : 'Almost done. Open the link in the email we sent you, on this phone.';
}

/**
 * Signs out and clears this phone, so the next account doesn't inherit these tasks.
 * Returns false, and changes nothing, when unsynced edits would be lost.
 */
export async function signOut(): Promise<boolean> {
  if (!supabase || !(await syncNow())) return false;
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) return false;
  repository.clear();
  refresh();
  return true;
}

/** Signs in with the link from a confirmation email. Other links are ignored. */
async function openAuthLink(url: string | null) {
  const link = url ? readAuthLink(url) : null;
  if (!link || !supabase) return;
  // The link works once. Without this it would be used again the next time the app starts.
  clearInitialURL();
  if ('error' in link) {
    update({
      linkMessage: 'This link has expired or was used before. Try signing in with your password.',
    });
    return;
  }
  const { error } = await supabase.auth.exchangeCodeForSession(link.code);
  // Fails when the account was made on another phone. The address is confirmed by then.
  if (error) update({ linkMessage: 'Your email is confirmed. Sign in with your password.' });
}

let started = false;

/** Call once, when the app opens. */
export function start() {
  if (started) return;
  started = true;
  refresh();
  void openAuthLink(getLinkingURL());
  addEventListener('url', ({ url }) => void openAuthLink(url));
  AppState.addEventListener('change', (next) => {
    if (next === 'active') {
      supabase?.auth.startAutoRefresh();
      changed();
    } else {
      supabase?.auth.stopAutoRefresh();
    }
  });
  supabase?.auth.onAuthStateChange((_event, session) => {
    const account = session?.user.email ?? null;
    if (account === state.account) return;
    update({ account, syncStatus: 'idle', linkMessage: null });
    scheduleSync();
  });
}
