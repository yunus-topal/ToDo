import { FlexWidget, ListWidget, TextWidget } from 'react-native-android-widget';

import { formatDay, type Day } from '../domain/dates';
import {
  percent,
  progressText,
  reachedText,
  timeLeft,
  unfinishedFirst,
  type DueTask,
} from '../domain/tasks';
import { dark, light, type Theme } from '../ui/theme';

export const WIDGET_NAME = 'Today';
export const TAP_TASK = 'TAP_TASK';

type Props = { items: DueTask[]; today: Day };

/** Android picks the version that matches the phone's light or dark mode. */
export function todayWidget(props: Props) {
  return {
    light: <TodayWidget {...props} theme={light} />,
    dark: <TodayWidget {...props} theme={dark} />,
  };
}

function TodayWidget({ items, today, theme }: Props & { theme: Theme }) {
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        padding: 12,
        borderRadius: 20,
        backgroundColor: theme.background,
      }}
    >
      <FlexWidget
        clickAction="OPEN_APP"
        accessibilityLabel="Open the app"
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 4,
          paddingBottom: 8,
        }}
      >
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget
            text={formatDay(today)}
            style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}
          />
        </FlexWidget>
        {items.length > 0 ? (
          <TextWidget text={reachedText(items)} style={{ color: theme.muted, fontSize: 13 }} />
        ) : null}
      </FlexWidget>
      {items.length > 0 ? (
        <ListWidget>
          {unfinishedFirst(items).map((item) => (
            <TaskRow key={item.task.id} item={item} today={today} theme={theme} />
          ))}
        </ListWidget>
      ) : (
        <TextWidget
          text="Nothing is due today."
          clickAction="OPEN_APP"
          style={{ color: theme.muted, fontSize: 14, padding: 4 }}
        />
      )}
    </FlexWidget>
  );
}

function TaskRow({ item, today, theme }: { item: DueTask; today: Day; theme: Theme }) {
  const { task, day, period, target, amount, ratio, overdue } = item;
  const reached = ratio >= 1;
  const tap = { clickAction: TAP_TASK, clickActionData: { taskId: task.id, day } };
  const open = { clickAction: 'OPEN_URI', clickActionData: { uri: `todo:///?log=${task.id}` } };
  const details = [
    target === null ? null : progressText(task, amount, target),
    period ? timeLeft(period, today) : null,
    overdue ? 'overdue' : null,
  ].filter((d) => d !== null);

  return (
    // The list has no gap of its own, so the space between rows is part of each row.
    <FlexWidget style={{ width: 'match_parent', paddingBottom: 6 }}>
      <FlexWidget
        {...(target === null ? tap : open)}
        accessibilityLabel={[task.title, percent(ratio), ...details].join(', ')}
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 14,
          backgroundColor: reached ? theme.reachedCard : theme.card,
        }}
      >
        <FlexWidget
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            borderWidth: 2,
            alignItems: 'center',
            justifyContent: 'center',
            borderColor: reached ? theme.accent : theme.border,
            backgroundColor: reached ? theme.accent : theme.card,
          }}
        >
          <TextWidget
            text={reached ? '✓' : ''}
            allowFontScaling={false}
            style={{ color: theme.onAccent, fontSize: 13, fontWeight: '700' }}
          />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, marginHorizontal: 12 }}>
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}>
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget
                text={task.title}
                maxLines={1}
                truncate="END"
                style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}
              />
            </FlexWidget>
            {target !== null ? (
              <TextWidget
                text={percent(ratio)}
                style={{
                  color: reached ? theme.accent : theme.text,
                  fontSize: 14,
                  fontWeight: '700',
                  marginLeft: 8,
                }}
              />
            ) : null}
          </FlexWidget>
          {details.length > 0 ? (
            <TextWidget
              text={details.join(', ')}
              maxLines={1}
              truncate="END"
              style={{ color: overdue ? theme.danger : theme.muted, fontSize: 12 }}
            />
          ) : null}
          {target !== null ? <Bar ratio={ratio} theme={theme} /> : null}
        </FlexWidget>
        {period ? (
          <FlexWidget
            {...tap}
            accessibilityLabel={`Add 1 to ${task.title}`}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.accent,
            }}
          >
            <TextWidget
              text="+1"
              allowFontScaling={false}
              style={{ color: theme.onAccent, fontSize: 15, fontWeight: '700' }}
            />
          </FlexWidget>
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}

function Bar({ ratio, theme }: { ratio: number; theme: Theme }) {
  // Android only takes whole numbers here.
  const filled = Math.round(Math.min(ratio, 1) * 100);
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 5,
        marginTop: 5,
        flexDirection: 'row',
        borderRadius: 3,
        overflow: 'hidden',
        backgroundColor: theme.track,
      }}
    >
      {filled > 0 ? (
        <FlexWidget style={{ flex: filled, height: 5, backgroundColor: theme.accent }} />
      ) : null}
      {filled < 100 ? <FlexWidget style={{ flex: 100 - filled, height: 5 }} /> : null}
    </FlexWidget>
  );
}
