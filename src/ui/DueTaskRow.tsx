import { Pressable, Text, View } from 'react-native';

import { describe } from '../domain/recurrence';
import { completionOn, percent, versionOn, type DueTask } from '../domain/tasks';
import { formatAmount } from './numbers';
import { useTheme } from './theme';

export function DueTaskRow({ item, onPress }: { item: DueTask; onPress: () => void }) {
  const theme = useTheme();
  const { task, day, amount, overdue } = item;
  const version = versionOn(task, day)!;
  const ratio = completionOn(task, day, amount);
  const done = ratio >= 1;
  const status =
    version.target === null
      ? done
        ? 'Done'
        : 'Not done'
      : `${formatAmount(amount)} of ${formatAmount(version.target)} ${task.unit}`.trim();

  return (
    <Pressable
      accessibilityRole={version.target === null ? 'checkbox' : 'button'}
      accessibilityState={version.target === null ? { checked: done } : undefined}
      accessibilityLabel={`${task.title}, ${status}`}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 16,
        gap: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.card,
        opacity: pressed ? 0.7 : 1,
      })}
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
            borderColor: done ? theme.accent : theme.border,
            backgroundColor: done ? theme.accent : 'transparent',
          }}
        >
          {done ? <Text style={{ color: theme.onAccent, fontWeight: '700' }}>✓</Text> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{task.title}</Text>
          <Text style={{ color: overdue ? theme.danger : theme.muted, fontSize: 14 }}>
            {overdue ? 'Overdue: ' : ''}
            {describe(version.recurrence)}
          </Text>
        </View>
        {version.target !== null ? (
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700' }}>
              {percent(ratio)}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{status}</Text>
          </View>
        ) : null}
      </View>
      {version.target !== null ? (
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
  );
}
