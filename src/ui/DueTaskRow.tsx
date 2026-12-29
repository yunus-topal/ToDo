import { Pressable, Text, View } from 'react-native';

import { formatAmount } from '../domain/numbers';
import { describe, ruleLetter } from '../domain/recurrence';
import { percent, progressText, versionOn, type DueTask } from '../domain/tasks';
import { LabelDots } from './labels';
import { ProgressRing } from './ProgressRing';
import { useTheme } from './theme';

/** One line per task, so that many fit on the screen. The log sheet has the details. */
export function DueTaskRow(props: { item: DueTask; onPress: () => void; onAddOne: () => void }) {
  const theme = useTheme();
  const { item } = props;
  const { task, day, period, target, amount, ratio, overdue } = item;
  const reached = ratio >= 1;
  const rule = versionOn(task, day)!.recurrence;
  const letter = ruleLetter(rule);
  const spoken = [
    task.title,
    target === null ? null : `${progressText(task, amount, target)}, ${percent(ratio)}`,
    overdue ? 'overdue' : describe(rule),
    task.labels.length > 0 ? `labels ${task.labels.join(', ')}` : null,
  ].filter((part) => part !== null);
  const ring = <ProgressRing ratio={ratio} tick={target === null} />;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: reached ? theme.accent : theme.border,
        backgroundColor: reached ? theme.reachedCard : theme.card,
      }}
    >
      {period ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add 1 to ${task.title}`}
          onPress={props.onAddOne}
          style={({ pressed }) => ({ padding: 5, paddingLeft: 8, opacity: pressed ? 0.5 : 1 })}
        >
          {ring}
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole={target === null ? 'checkbox' : 'button'}
        accessibilityState={target === null ? { checked: reached } : undefined}
        accessibilityLabel={spoken.join(', ')}
        onPress={props.onPress}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 52,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingLeft: period ? 5 : 8,
          paddingRight: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        {period ? null : ring}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text
            numberOfLines={2}
            style={{
              flexShrink: 1,
              color: theme.text,
              fontSize: 16,
              lineHeight: 20,
              fontWeight: '600',
            }}
          >
            {task.title}
          </Text>
          <LabelDots labels={task.labels} />
        </View>
        {target !== null ? (
          <Text numberOfLines={1} style={{ maxWidth: 110, color: theme.muted, fontSize: 13 }}>
            {`${formatAmount(amount)}/${formatAmount(target)} ${task.unit}`.trim()}
          </Text>
        ) : null}
        {overdue ? <Text style={{ color: theme.danger, fontSize: 13 }}>Overdue</Text> : null}
        {letter !== '' ? (
          <Text
            style={{
              minWidth: 20,
              textAlign: 'center',
              color: theme.muted,
              fontSize: 13,
              fontWeight: '700',
            }}
          >
            {letter}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}
