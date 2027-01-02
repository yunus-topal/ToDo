import { clearInitialURL, getLinkingURL, parse } from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, formatDay, type Day } from '../domain/dates';
import { averageCompletion, percent, tasksFor, versionOn, type DueTask } from '../domain/tasks';
import { tapTask, useAppState } from '../state/store';
import { Button, Chip, Row } from '../ui/controls';
import { DueTaskRow } from '../ui/DueTaskRow';
import { FilterBar, LabelChips, useLabelFilter } from '../ui/LabelFilter';
import { LogSheet } from '../ui/LogSheet';
import { RepeatChips, useRepeatFilter } from '../ui/RepeatFilter';
import { useTheme } from '../ui/theme';

type Filter = 'all' | 'open' | 'reached';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'To do' },
  { value: 'reached', label: 'Reached' },
];

/**
 * The task in the link that started the app. The router waits only 150 ms for that link, so a slow
 * start would lose it.
 */
function takeLaunchLog(): string | null {
  const url = getLinkingURL();
  clearInitialURL();
  const id = url ? parse(url).queryParams?.log : null;
  return typeof id === 'string' ? id : null;
}

export default function TodayScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { tasks, amountOf, today } = useAppState();
  // null follows the calendar, so the screen moves on by itself at midnight.
  const [chosenDay, setChosenDay] = useState<Day | null>(null);
  const [logging, setLogging] = useState<DueTask | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const day = chosenDay ?? today;
  const { matching, choice } = useLabelFilter(tasks);
  // Every version, because an earlier day can show a task with the rule it had then.
  const repeat = useRepeatFilter(tasks.flatMap((t) => t.versions.map((v) => v.recurrence)));
  const items = tasksFor(matching, day, today, amountOf).filter((i) =>
    repeat.matches(versionOn(i.task, i.day)!.recurrence),
  );
  const shown = items.filter((i) => filter === 'all' || i.ratio >= 1 === (filter === 'reached'));
  const daily = shown.filter((i) => i.period === null);
  const ongoing = shown.filter((i) => i.period !== null);
  const average = averageCompletion(items);
  const subtitle = [
    day === today ? formatDay(day) : null,
    // A day that hasn't come yet has no score.
    average !== null && day <= today ? `${percent(average)} on average` : null,
  ].filter((part) => part !== null);
  const go = (next: Day) => setChosenDay(next === today ? null : next);

  // The widget opens the app with the task to log.
  const { log } = useLocalSearchParams<{ log?: string }>();
  const [launchLog, setLaunchLog] = useState(takeLaunchLog);
  const linkedId = log ?? launchLog;
  const linked = linkedId
    ? tasksFor(tasks, today, today, amountOf).find((i) => i.task.id === linkedId)
    : undefined;
  const sheetItem = linked ?? logging;

  function closeSheet() {
    setLogging(null);
    setLaunchLog(null);
    clearInitialURL();
    if (log) router.setParams({ log: undefined });
  }

  function press(item: DueTask) {
    if (item.target === null) tapTask(item);
    else setLogging(item);
  }

  const row = (item: DueTask) => (
    <DueTaskRow
      key={item.task.id}
      item={item}
      onPress={() => press(item)}
      onAddOne={() => tapTask(item)}
    />
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
        {tasks.length > 0 ? (
          <FilterBar>
            {FILTERS.map(({ value, label }) => (
              <Chip
                key={value}
                compact
                label={label}
                selected={filter === value}
                onPress={() => setFilter(value)}
              />
            ))}
            {repeat.choice.kinds.length > 0 || choice.labels.length > 0 ? (
              // One of the chips above is always on, so this shows that the next ones are separate.
              <View style={{ width: 1, marginVertical: 8, backgroundColor: theme.border }} />
            ) : null}
            <RepeatChips {...repeat.choice} />
            <LabelChips {...choice} />
          </FilterBar>
        ) : null}
        {daily.length > 0 ? (
          <Heading>{day === today ? 'Due today' : 'Due this day'}</Heading>
        ) : null}
        {daily.map(row)}
        {ongoing.length > 0 ? <Heading>Ongoing</Heading> : null}
        {ongoing.map(row)}
        {shown.length === 0 ? (
          <Text style={{ color: theme.muted, fontSize: 16, paddingVertical: 24 }}>
            {tasks.length === 0
              ? 'Add your first task to get started.'
              : items.length === 0
                ? choice.chosen.length > 0 || repeat.choice.chosen.length > 0
                  ? 'No tasks that match these filters are due on this day.'
                  : 'No tasks are due on this day.'
                : filter === 'open'
                  ? 'Everything here has reached its target.'
                  : 'Nothing has reached its target yet.'}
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
        <Button label="Progress" onPress={() => router.push('/progress')} />
        <Button label="Tasks" onPress={() => router.push('/tasks')} />
        <View style={{ flex: 1 }}>
          <Button kind="primary" label="Add task" onPress={() => router.push('/task/new')} />
        </View>
      </View>
      {sheetItem ? (
        <LogSheet key={sheetItem.task.id} item={sheetItem} onClose={closeSheet} />
      ) : null}
    </View>
  );
}

function Heading({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <Text style={{ color: theme.muted, fontSize: 14, fontWeight: '600', marginTop: 4 }}>
      {children}
    </Text>
  );
}
