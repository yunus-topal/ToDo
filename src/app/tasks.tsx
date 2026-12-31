import { router, Stack } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describe } from '../domain/recurrence';
import { currentVersion, type Task } from '../domain/tasks';
import { useAppState } from '../state/store';
import { LabelFilter, useLabelFilter } from '../ui/LabelFilter';
import { LabelPills } from '../ui/labels';
import { useTheme } from '../ui/theme';

export default function TasksScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { tasks } = useAppState();
  const { matching, choice } = useLabelFilter(tasks);
  const active = matching.filter((t) => t.archivedOn === null);
  const isPeriod = (t: Task) => currentVersion(t).recurrence.type === 'period';
  const groups = [
    { title: 'On certain days', tasks: active.filter((t) => !isPeriod(t)) },
    { title: 'Over a period', tasks: active.filter(isPeriod) },
    { title: 'Archived', tasks: matching.filter((t) => t.archivedOn !== null) },
  ].filter((g) => g.tasks.length > 0);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 20 + insets.bottom }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 20 }}>
              <HeaderLink label="Sharing" onPress={() => router.push('/share')} />
              <HeaderLink label="Account" onPress={() => router.push('/account')} />
            </View>
          ),
        }}
      />
      {tasks.length === 0 ? (
        <Text style={{ color: theme.muted, fontSize: 16 }}>You have no tasks yet.</Text>
      ) : null}
      <LabelFilter {...choice} />
      {groups.map((group) => (
        <View key={group.title} style={{ gap: 12, marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700' }}>{group.title}</Text>
          {group.tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

function HeaderLink({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      onPress={onPress}
    >
      <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function TaskRow({ task }: { task: Task }) {
  const theme = useTheme();
  const { recurrence, target } = currentVersion(task);
  const details = [
    describe(recurrence),
    target === null ? null : `${target} ${task.unit}`.trim(),
    task.reminderTime === null ? null : `reminder at ${task.reminderTime}`,
  ].filter((d) => d !== null);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
      style={({ pressed }) => ({
        padding: 16,
        gap: 4,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.card,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{task.title}</Text>
      <Text style={{ color: theme.muted, fontSize: 14 }}>{details.join(' · ')}</Text>
      <LabelPills labels={task.labels} />
    </Pressable>
  );
}
