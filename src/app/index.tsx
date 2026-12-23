import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, formatDay, type Day } from '../domain/dates';
import {
  averageCompletion,
  currentVersion,
  percent,
  tasksFor,
  versionOn,
  type DueTask,
} from '../domain/tasks';
import { setAmount, useAppState } from '../state/store';
import { Button, Chip, Row } from '../ui/controls';
import { DueTaskRow } from '../ui/DueTaskRow';
import { LogSheet } from '../ui/LogSheet';
import { useTheme } from '../ui/theme';

export default function TodayScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { tasks, amountOf, today } = useAppState();
  // null follows the calendar, so the screen moves on by itself at midnight.
  const [chosenDay, setChosenDay] = useState<Day | null>(null);
  const [logging, setLogging] = useState<DueTask | null>(null);

  const day = chosenDay ?? today;
  const items = tasksFor(tasks, day, today, amountOf);
  const average = averageCompletion(items);
  const subtitle = [
    day === today ? formatDay(day) : null,
    // A day that hasn't come yet has no score.
    average !== null && day <= today ? `${percent(average)} on average` : null,
  ].filter((part) => part !== null);
  const go = (next: Day) => setChosenDay(next === today ? null : next);

  function press(item: DueTask) {
    const target = (versionOn(item.task, item.day) ?? currentVersion(item.task)).target;
    if (target === null) setAmount(item.task, item.day, item.amount > 0 ? 0 : 1);
    else setLogging(item);
  }

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontSize: 30, fontWeight: '800' }}>
              {day === today ? 'Today' : formatDay(day)}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 15 }}>{subtitle.join(', ')}</Text>
          </View>
          <Chip label="‹" onPress={() => go(addDays(day, -1))} />
          <Chip label="›" onPress={() => go(addDays(day, 1))} />
        </View>
        {day !== today ? (
          <Row>
            <Chip label="Back to today" onPress={() => setChosenDay(null)} />
          </Row>
        ) : null}
        {items.map((item) => (
          <DueTaskRow key={item.task.id} item={item} onPress={() => press(item)} />
        ))}
        {items.length === 0 ? (
          <Text style={{ color: theme.muted, fontSize: 16, paddingVertical: 24 }}>
            {tasks.length === 0
              ? 'Add your first task to get started.'
              : 'No tasks are due on this day.'}
          </Text>
        ) : null}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 12 + insets.bottom,
          borderTopWidth: 1,
          borderColor: theme.border,
        }}
      >
        <Button label="All tasks" onPress={() => router.push('/tasks')} />
        <Button label="Account" onPress={() => router.push('/account')} />
        <View style={{ flex: 1 }}>
          <Button kind="primary" label="Add task" onPress={() => router.push('/task/new')} />
        </View>
      </View>
      {logging ? <LogSheet item={logging} onClose={() => setLogging(null)} /> : null}
    </View>
  );
}
