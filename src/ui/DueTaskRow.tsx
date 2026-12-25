import { Pressable, Text, View } from 'react-native';

import { daysBetween, formatDay, formatRange, type Day } from '../domain/dates';
import { describe } from '../domain/recurrence';
import { percent, progressText, versionOn, type DueTask } from '../domain/tasks';
import { useTheme } from './theme';

function when({ task, day, period, overdue }: DueTask, today: Day): string {
  if (overdue) return `Overdue since ${formatDay(day)}`;
  const rule = describe(versionOn(task, day)!.recurrence);
  if (!period) return rule;
  if (today < period.start || today > period.end) return formatRange(period.start, period.end);
  const left = daysBetween(today, period.end);
  return `${rule}, ${left === 0 ? 'last day' : left === 1 ? '1 day left' : `${left} days left`}`;
}

export function DueTaskRow(props: {
  item: DueTask;
  today: Day;
  onPress: () => void;
  onAddOne: () => void;
}) {
  const theme = useTheme();
  const { item } = props;
  const { task, target, amount, ratio, overdue } = item;
  const reached = ratio >= 1;
  const status = target === null ? null : progressText(task, amount, target);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: reached ? theme.accent : theme.border,
        backgroundColor: reached ? theme.reachedCard : theme.card,
      }}
    >
      <Pressable
        accessibilityRole={status === null ? 'checkbox' : 'button'}
        accessibilityState={status === null ? { checked: reached } : undefined}
        accessibilityLabel={status === null ? task.title : `${task.title}, ${status}`}
        onPress={props.onPress}
        style={({ pressed }) => ({ flex: 1, padding: 16, gap: 12, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              borderWidth: 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderColor: reached ? theme.accent : theme.border,
              backgroundColor: reached ? theme.accent : 'transparent',
            }}
          >
            {reached ? <Text style={{ color: theme.onAccent, fontWeight: '700' }}>✓</Text> : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{task.title}</Text>
            <Text style={{ color: overdue ? theme.danger : theme.muted, fontSize: 14 }}>
              {when(item, props.today)}
            </Text>
          </View>
          {status !== null ? (
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text
                style={{
                  color: reached ? theme.accent : theme.text,
                  fontSize: 17,
                  fontWeight: '700',
                }}
              >
                {percent(ratio)}
              </Text>
              <Text style={{ color: theme.muted, fontSize: 14 }}>{status}</Text>
            </View>
          ) : null}
        </View>
        {status !== null ? (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.track }}>
            <View
              style={{
                height: 6,
                borderRadius: 3,
                width: `${Math.min(ratio, 1) * 100}%`,
                backgroundColor: theme.accent,
              }}
            />
          </View>
        ) : null}
      </Pressable>
      {item.period ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add 1 to ${task.title}`}
          onPress={props.onAddOne}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            marginRight: 14,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.accent,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ color: theme.onAccent, fontSize: 17, fontWeight: '700' }}>+1</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
