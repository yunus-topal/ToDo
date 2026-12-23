import * as Notifications from 'expo-notifications';

import { atTime } from '../domain/dates';
import { versionOn, type Reminder } from '../domain/tasks';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Asks once. Android stops showing the prompt after the user has refused it. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

// Android 13 only shows the permission prompt once the app has a channel.
async function ensureChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Task reminders',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

function describeReminder({ task, day }: Reminder): string {
  const target = versionOn(task, day)?.target ?? null;
  return target === null ? 'Due today' : `Today's target: ${target} ${task.unit}`.trim();
}

let queue: Promise<void> = Promise.resolve();

/** Makes the scheduled notifications match `reminders`, touching only what changed. */
export function syncReminders(reminders: Reminder[]): Promise<void> {
  queue = queue.then(() => apply(reminders)).catch((e) => console.warn('Reminders failed', e));
  return queue;
}

async function apply(reminders: Reminder[]) {
  // The text is part of the identifier, so renaming a task replaces its notifications.
  const wanted = new Map(
    reminders.map((r) => {
      const body = describeReminder(r);
      return [[r.task.id, r.day, r.time, r.task.title, body].join('|'), { ...r, body }];
    }),
  );
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const { identifier } of scheduled) {
    if (!wanted.delete(identifier)) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    }
  }
  if (wanted.size === 0) return;
  await ensureChannel();
  for (const [identifier, { task, day, time, body }] of wanted) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: task.title, body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: atTime(day, time),
        channelId: CHANNEL,
      },
    });
  }
}
