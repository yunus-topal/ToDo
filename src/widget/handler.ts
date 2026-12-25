import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { tasksFor } from '../domain/tasks';
import { getAppState, outsideUpdatesDone, refresh, tapTask } from '../state/store';
import { TAP_TASK, todayWidget } from './TodayWidget';

/**
 * Android runs this when the widget is added, resized or tapped, and every 30 minutes. The app may
 * be closed at the time.
 */
export async function handleWidget(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetAction === 'WIDGET_DELETED') return;
  refresh();
  if (props.widgetAction === 'WIDGET_CLICK' && props.clickAction === TAP_TASK) {
    tap(String(props.clickActionData?.taskId), String(props.clickActionData?.day));
  }
  const { tasks, today, amountOf } = getAppState();
  props.renderWidget(todayWidget({ items: tasksFor(tasks, today, today, amountOf), today }));
  await outsideUpdatesDone();
}

/** Logs on the day the widget was showing, which just after midnight can still be yesterday. */
function tap(taskId: string, day: string) {
  const { tasks, today, amountOf } = getAppState();
  const item =
    tasksFor(tasks, today, today, amountOf).find((i) => i.task.id === taskId && i.day === day) ??
    tasksFor(tasks, day, today, amountOf).find((i) => i.task.id === taskId);
  if (item) tapTask(item);
}
