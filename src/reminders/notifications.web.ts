// The web build exists only to preview screens during development, so it has no reminders.
import type { Reminder } from '../domain/tasks';

export async function requestReminderPermission(): Promise<boolean> {
  return true;
}

export async function syncReminders(_reminders: Reminder[]): Promise<void> {}
