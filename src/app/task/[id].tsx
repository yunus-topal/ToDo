import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayOfMonth, formatDay, weekday, type Day } from '../../domain/dates';
import { WEEK_ORDER, WEEKDAY_NAMES, type Recurrence } from '../../domain/recurrence';
import { currentVersion, type Task, type TaskDraft } from '../../domain/tasks';
import { requestReminderPermission } from '../../reminders/notifications';
import { createTask, deleteTask, editTask, setArchived, useAppState } from '../../state/store';
import { Button, Chip, Field, Input, Row } from '../../ui/controls';
import { formatAmount, parseAmount } from '../../ui/numbers';
import { pickDay, pickTime } from '../../ui/pickers';

const RULES: { type: Recurrence['type']; label: string }[] = [
  { type: 'interval', label: 'Every X days' },
  { type: 'weekly', label: 'Weekdays' },
  { type: 'monthly', label: 'Monthly' },
  { type: 'once', label: 'Once' },
];

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tasks, today } = useAppState();
  const task = tasks.find((t) => t.id === id);
  if (!task && id !== 'new') return null;
  return <TaskForm key={id} task={task} today={today} />;
}

function toggle(list: number[], value: number): number[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function TaskForm({ task, today }: { task: Task | undefined; today: Day }) {
  const insets = useSafeAreaInsets();
  const version = task && currentVersion(task);
  const rule = version?.recurrence;

  const [title, setTitle] = useState(task?.title ?? '');
  const [measured, setMeasured] = useState(version ? version.target !== null : false);
  const [target, setTarget] = useState(version?.target ? formatAmount(version.target) : '');
  const [unit, setUnit] = useState(task?.unit ?? '');
  const [type, setType] = useState<Recurrence['type']>(rule?.type ?? 'interval');
  const [every, setEvery] = useState(rule?.type === 'interval' ? String(rule.every) : '1');
  const [weekdays, setWeekdays] = useState(rule?.type === 'weekly' ? rule.days : [weekday(today)]);
  const [monthDays, setMonthDays] = useState(
    rule?.type === 'monthly' ? rule.days : [dayOfMonth(today)],
  );
  const [start, setStart] = useState(
    rule?.type === 'once' ? rule.date : rule?.type === 'interval' ? rule.anchor : today,
  );
  const [reminderTime, setReminderTime] = useState(task?.reminderTime ?? null);

  function buildRule(): Recurrence | null {
    switch (type) {
      case 'once':
        return { type, date: start };
      case 'interval': {
        const n = /^\d+$/.test(every.trim()) ? Number(every) : 0;
        return n >= 1 && n <= 3650 ? { type, every: n, anchor: start } : null;
      }
      case 'weekly':
        return weekdays.length > 0 ? { type, days: [...weekdays].sort((a, b) => a - b) } : null;
      case 'monthly':
        return monthDays.length > 0 ? { type, days: [...monthDays].sort((a, b) => a - b) } : null;
    }
  }

  function buildDraft(): TaskDraft | null {
    const recurrence = buildRule();
    const amount = measured ? parseAmount(target) : null;
    if (!recurrence || title.trim() === '' || (measured && !amount)) return null;
    return {
      title: title.trim(),
      unit: measured ? unit.trim() : '',
      recurrence,
      target: amount,
      reminderTime,
      start,
    };
  }

  const draft = buildDraft();
  // A weekly or monthly rule only needs a start date when the task is new.
  const showStart = !task || type === 'once' || type === 'interval';

  function save() {
    if (!draft) return;
    if (task) editTask(task, draft);
    else createTask(draft);
    router.back();
  }

  function chooseReminder() {
    pickTime(reminderTime ?? '20:00', async (time) => {
      setReminderTime(time);
      if (!(await requestReminderPermission())) {
        Alert.alert(
          'Notifications are off',
          'Turn on notifications for this app in Android settings to get reminders.',
        );
      }
    });
  }

  function confirmDelete(target: Task) {
    Alert.alert('Delete this task?', 'Everything you logged for it is deleted too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          router.back();
          deleteTask(target);
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={insets.top + 56}
      style={{ flex: 1 }}
    >
      <Stack.Screen options={{ title: task ? 'Edit task' : 'New task' }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: 20 + insets.bottom }}
      >
        <Field label="Name">
          <Input
            accessibilityLabel="Name"
            autoFocus={!task}
            maxLength={200}
            placeholder="Read a book"
            value={title}
            onChangeText={setTitle}
          />
        </Field>

        <Field
          label="How do you track it?"
          hint={measured ? 'Reaching the target is 100%. You can log more than that.' : undefined}
        >
          <Row>
            <Chip label="Done or not" selected={!measured} onPress={() => setMeasured(false)} />
            <Chip label="An amount" selected={measured} onPress={() => setMeasured(true)} />
          </Row>
          {measured ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input
                accessibilityLabel="Target"
                keyboardType="decimal-pad"
                placeholder="15"
                value={target}
                onChangeText={setTarget}
                style={{ flex: 1 }}
              />
              <Input
                accessibilityLabel="Unit"
                autoCapitalize="none"
                maxLength={40}
                placeholder="minutes"
                value={unit}
                onChangeText={setUnit}
                style={{ flex: 2 }}
              />
            </View>
          ) : null}
        </Field>

        <Field
          label="Repeat"
          hint={
            type === 'monthly' && monthDays.some((d) => d > 28)
              ? 'In shorter months this falls on the last day.'
              : type === 'interval'
                ? 'Number of days between repeats. 1 means every day.'
                : undefined
          }
        >
          <Row>
            {RULES.map((r) => (
              <Chip
                key={r.type}
                label={r.label}
                selected={type === r.type}
                onPress={() => setType(r.type)}
              />
            ))}
          </Row>
          {type === 'interval' ? (
            <Input
              accessibilityLabel="Number of days"
              keyboardType="number-pad"
              value={every}
              onChangeText={setEvery}
            />
          ) : null}
          {type === 'weekly' ? (
            <Row>
              {WEEK_ORDER.map((d) => (
                <Chip
                  key={d}
                  label={WEEKDAY_NAMES[d]}
                  selected={weekdays.includes(d)}
                  onPress={() => setWeekdays(toggle(weekdays, d))}
                />
              ))}
            </Row>
          ) : null}
          {type === 'monthly' ? (
            <Row>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <Chip
                  key={d}
                  label={String(d)}
                  selected={monthDays.includes(d)}
                  onPress={() => setMonthDays(toggle(monthDays, d))}
                />
              ))}
            </Row>
          ) : null}
        </Field>

        {showStart ? (
          <Field label={type === 'once' ? 'Date' : task ? 'Counting from' : 'Starts'}>
            <Row>
              <Chip label={formatDay(start)} onPress={() => pickDay(start, setStart)} />
            </Row>
          </Field>
        ) : null}

        <Field label="Reminder">
          <Row>
            <Chip
              label={reminderTime ?? 'Set a time'}
              selected={reminderTime !== null}
              onPress={chooseReminder}
            />
            {reminderTime !== null ? (
              <Chip label="Remove" onPress={() => setReminderTime(null)} />
            ) : null}
          </Row>
        </Field>

        <Button kind="primary" label="Save" disabled={!draft} onPress={save} />
        {task ? (
          <View style={{ gap: 8 }}>
            <Button
              label={task.archivedOn === null ? 'Archive' : 'Restore'}
              onPress={() => {
                router.back();
                setArchived(task, task.archivedOn === null);
              }}
            />
            <Button kind="danger" label="Delete" onPress={() => confirmDelete(task)} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
