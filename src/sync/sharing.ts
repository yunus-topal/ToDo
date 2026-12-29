import type { Day } from '../domain/dates';
import {
  readParticipants,
  readPreview,
  readShares,
  type Participant,
  type Share,
  type SharePreview,
} from '../domain/sharing';
import { supabase } from './supabase';

/** Throws an error with a message that can be shown to the user. */
async function call(name: string, args: object = {}): Promise<unknown> {
  if (!supabase) throw new Error('This build has no sync settings.');
  const { data, error, status } = await supabase.rpc(name, args);
  if (!error) return data;
  // P0001 marks the messages that the server functions wrote themselves.
  if (error.code === 'P0001') throw new Error(error.message);
  console.warn(name, error);
  throw new Error(
    status === 0 ? "Couldn't reach the server. Check your connection." : 'Something went wrong.',
  );
}

export async function createShare(
  taskIds: string[],
  name: string,
  compare: boolean,
): Promise<string> {
  return String(await call('create_share', { task_ids: taskIds, display_name: name, compare }));
}

export async function getShare(code: string): Promise<SharePreview> {
  const data = await call('get_share', { share_code: code });
  if (data === null) throw new Error('No share has this code. It may have been stopped.');
  const preview = readPreview(data);
  if (!preview) throw new Error("This app can't read the share. Try updating it.");
  return preview;
}

/** `taskIds` follows the order of the shared tasks, with null for tasks that weren't imported. */
export async function joinShare(code: string, name: string, taskIds: (string | null)[]) {
  await call('join_share', { share_code: code, display_name: name, task_ids: taskIds });
}

export async function myShares(): Promise<Share[]> {
  return readShares(await call('my_shares'));
}

export async function leaveShare(id: string) {
  await call('leave_share', { share_id: id });
}

export async function compareShare(id: string, since: Day): Promise<Participant[]> {
  return readParticipants(await call('compare_share', { share_id: id, since }));
}
