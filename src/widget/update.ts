import { requestWidgetUpdate } from 'react-native-android-widget';

import type { Day } from '../domain/dates';
import { tasksFor, type AmountLookup, type Task } from '../domain/tasks';
import { todayWidget, WIDGET_NAME } from './TodayWidget';

type Data = { tasks: Task[]; today: Day; amountOf: AmountLookup };

/** Redraws every copy of the widget on the home screen. */
export async function updateWidget({ tasks, today, amountOf }: Data): Promise<void> {
  try {
    await requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => todayWidget({ items: tasksFor(tasks, today, today, amountOf), today }),
    });
  } catch (error) {
    console.warn('Widget update failed', error);
  }
}
