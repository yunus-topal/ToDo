import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayOfMonth, formatDay, formatRange, weekday, type Day } from '../../domain/dates';
import {
  WEEK_ORDER,
  WEEKDAY_NAMES,
  type DayRule,
  type PeriodUnit,
  type Recurrence,
} from '../../domain/recurrence';
import {
  currentVersion,
  percent,
  progressText,
  type Task,
  type TaskDraft,
} from '../../domain/tasks';
import { addLabel, allLabels, colorOf, type LabelColor } from '../../domain/labels';
import { pastPeriods } from '../../domain/progress';
import { requestReminderPermission } from '../../reminders/notifications';
import {
  createTask,
  deleteTask,
  editTask,
  setArchived,
  setLabelColors,
  useAppState,
} from '../../state/store';
import { Button, Chip, Field, Input, Row } from '../../ui/controls';
import { formatAmount, parseAmount } from '../../domain/numbers';
import { ColorPicker } from '../../ui/labels';
import { useLabelPalette, useTheme } from '../../ui/theme';
import { pickDay, pickTime } from '../../ui/pickers';

const DAY_RULES: { type: DayRule['type']; label: string }[] = [
  { type: 'interval', label: 'Every X days' },
  { type: 'weekly', label: 'Weekdays' },
  { type: 'monthly', label: 'Monthly' },
  { type: 'once', label: 'Once' },
];

const PERIOD_UNITS: { unit: PeriodUnit; label: string }[] = [
  { unit: 'week', label: 'Weeks' },
  { unit: 'month', label: 'Months' },
  { unit: 'day', label: 'Days' },
];

const PERIOD_HINTS: Record<PeriodUnit, string> = {
  week: 'Starts again every Monday.',
  month: 'Starts again on the 1st of every month.',
  day: 'Starts again every day.',
};

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tasks, today } = useAppState();
  const task = tasks.find((t) => t.id === id);
  if (!task && id !== 'new') return null;
  return <TaskForm key={id} task={task} today={today} knownLabels={allLabels(tasks)} />;
}

function parseCount(text: string, max: number): number | null {
  const n = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return n >= 1 && n <= max ? n : null;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function TaskForm(props: { task: Task | undefined; today: Day; knownLabels: string[] }) {
  const { task, today, knownLabels } = props;
  const { labelColors } = useAppState();
  const palette = useLabelPalette();
  const insets = useSafeAreaInsets();
  const version = task && currentVersion(task);
  const rule = version?.recurrence;

  const [title, setTitle] = useState(task?.title ?? '');
  const [labels, setLabels] = useState(task?.labels ?? []);
  const [colors, setColors] = useState<Record<string, LabelColor>>({});
  const [newLabel, setNewLabel] = useState('');
  const [measured, setMeasured] = useState(version ? version.target !== null : false);
  const [target, setTarget] = useState(version?.target ? formatAmount(version.target) : '');
  const [unit, setUnit] = useState(task?.unit ?? '');
  const [isPeriod, setIsPeriod] = useState(rule?.type === 'period');
  const [periodUnit, setPeriodUnit] = useState(rule?.type === 'period' ? rule.unit : 'week');
  const [periodLength, setPeriodLength] = useState(
    rule?.type === 'period' ? String(rule.every) : '1',
  );
  const [type, setType] = useState<DayRule['type']>(
    rule && rule.type !== 'period' && rule.type !== 'never' ? rule.type : 'interval',
  );
  const [every, setEvery] = useState(rule?.type === 'interval' ? String(rule.every) : '1');
  const [weekdays, setWeekdays] = useState(rule?.type === 'weekly' ? rule.days : [weekday(today)]);
  const [monthDays, setMonthDays] = useState(
    rule?.type === 'monthly' ? rule.days : [dayOfMonth(today)],
  );
  const [start, setStart] = useState(
    rule?.type === 'once'
      ? rule.date
      : rule?.type === 'interval' || rule?.type === 'period'
        ? rule.anchor
        : today,
  );
  const [reminderTime, setReminderTime] = useState(task?.reminderTime ?? null);

  // Single weeks and months follow the calendar. Longer blocks and days need a first day.
  const needsAnchor = isPeriod && (periodUnit === 'day' || periodLength.trim() !== '1');
  const isMeasured = isPeriod || measured;

  function buildRule(): Recurrence | null {
    if (isPeriod) {
      const length = parseCount(periodLength, periodUnit === 'day' ? 365 : 52);
      return length === null
        ? null
        : { type: 'period', unit: periodUnit, every: length, anchor: start };
    }
    switch (type) {
      case 'once':
        return { type, date: start };
      case 'interval': {
        const n = parseCount(every, 3650);
        return n === null ? null : { type, every: n, anchor: start };
      }
      case 'weekly':
        return weekdays.length > 0 ? { type, days: [...weekdays].sort((a, b) => a - b) } : null;
      case 'monthly':
        return monthDays.length > 0 ? { type, days: [...monthDays].sort((a, b) => a - b) } : null;
    }
  }

  function buildDraft(): TaskDraft | null {
    const recurrence = buildRule();
    const amount = isMeasured ? parseAmount(target) : null;
    if (!recurrence || title.trim() === '' || (isMeasured && !amount)) return null;
    return {
      title: title.trim(),
      unit: isMeasured ? unit.trim() : '',
      // Includes a label that was typed but not added yet.
      labels: addLabel(labels, newLabel, knownLabels),
      recurrence,
      target: amount,
      reminderTime,
      start: isPeriod && !needsAnchor ? today : start,
    };
  }

  const draft = buildDraft();
  // A weekly or monthly rule only needs a start date when the task is new.
  const showStart = isPeriod ? needsAnchor : !task || type === 'once' || type === 'interval';

  function save() {
    if (!draft) return;
    setLabelColors(colors);
    if (task) editTask(task, draft);
    else createTask(draft);
    router.back();
  }

  function saveLabel() {
    setLabels(addLabel(labels, newLabel, knownLabels));
    setNewLabel('');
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
          label="Labels"
          hint={labels.length > 0 ? 'A color applies to every task with that label.' : undefined}
        >
          {knownLabels.length + labels.length > 0 ? (
            <Row>
              {[...new Set([...knownLabels, ...labels])].map((label) => (
                <Chip
                  key={label}
                  label={label}
                  dot={palette[colors[label] ?? colorOf(label, labelColors)]}
                  selected={labels.includes(label)}
                  onPress={() => setLabels(toggle(labels, label))}
                />
              ))}
            </Row>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Input
              accessibilityLabel="New label"
              maxLength={30}
              placeholder="New label, such as Health"
              style={{ flex: 1 }}
              submitBehavior="submit"
              value={newLabel}
              onChangeText={setNewLabel}
              onSubmitEditing={saveLabel}
            />
            <Button label="Add" disabled={newLabel.trim() === ''} onPress={saveLabel} />
          </View>
          {labels.map((label) => (
            <ColorPicker
              key={label}
              label={label}
              color={colors[label] ?? colorOf(label, labelColors)}
              onPick={(color) => setColors({ ...colors, [label]: color })}
            />
          ))}
        </Field>

        <Field
          label="When?"
          hint={
            isPeriod
              ? 'Any day counts. The task stays in your list and starts again each period.'
              : undefined
          }
        >
          <Row>
            <Chip label="On certain days" selected={!isPeriod} onPress={() => setIsPeriod(false)} />
            <Chip label="Over a period" selected={isPeriod} onPress={() => setIsPeriod(true)} />
          </Row>
        </Field>

        <Field
          label={isPeriod ? 'Target for each period' : 'How do you track it?'}
          hint={isMeasured ? 'Reaching the target is 100%. You can log more than that.' : undefined}
        >
          {!isPeriod ? (
            <Row>
              <Chip label="Done or not" selected={!measured} onPress={() => setMeasured(false)} />
              <Chip label="An amount" selected={measured} onPress={() => setMeasured(true)} />
            </Row>
          ) : null}
          {isMeasured ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input
                accessibilityLabel="Target"
                keyboardType="decimal-pad"
                placeholder={isPeriod ? '5' : '15'}
                value={target}
                onChangeText={setTarget}
                style={{ flex: 1 }}
              />
              <Input
                accessibilityLabel="Unit"
                autoCapitalize="none"
                maxLength={40}
                placeholder={isPeriod ? 'visits' : 'minutes'}
                value={unit}
                onChangeText={setUnit}
                style={{ flex: 2 }}
              />
            </View>
          ) : null}
        </Field>

        {isPeriod ? (
          <Field
            label="Length of a period"
            hint={periodLength.trim() === '1' ? PERIOD_HINTS[periodUnit] : undefined}
          >
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input
                accessibilityLabel="Length"
                keyboardType="number-pad"
                value={periodLength}
                onChangeText={setPeriodLength}
                style={{ width: 72 }}
              />
              <Row>
                {PERIOD_UNITS.map((p) => (
                  <Chip
                    key={p.unit}
                    label={p.label}
                    selected={periodUnit === p.unit}
                    onPress={() => setPeriodUnit(p.unit)}
                  />
                ))}
              </Row>
            </View>
          </Field>
        ) : (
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
              {DAY_RULES.map((r) => (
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
        )}

        {showStart ? (
          <Field
            label={
              isPeriod
                ? 'First period starts'
                : type === 'once'
                  ? 'Date'
                  : task
                    ? 'Counting from'
                    : 'Starts'
            }
          >
            <Row>
              <Chip label={formatDay(start)} onPress={() => pickDay(start, setStart)} />
            </Row>
          </Field>
        ) : null}

        <Field
          label="Reminder"
          hint={
            isPeriod
              ? 'Comes daily until you reach the target, except on days you already logged.'
              : undefined
          }
        >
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
        {task ? <PastPeriods task={task} /> : null}
        {task ? (
          <View style={{ gap: 8 }}>
            <Button
              label="Share"
              onPress={() => router.push({ pathname: '/share/new', params: { task: task.id } })}
            />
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

function PastPeriods({ task }: { task: Task }) {
  const theme = useTheme();
  const { today, amountOf } = useAppState();
  const periods = pastPeriods(task, today, amountOf);
  if (periods.length === 0) return null;
  return (
    <Field label="Earlier periods">
      {periods.map((p) => (
        <View key={p.start} style={{ flexDirection: 'row', gap: 12 }}>
          <Text style={{ flex: 1, color: theme.text, fontSize: 15 }}>
            {formatRange(p.start, p.end)}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 15 }}>
            {progressText(task, p.amount, p.target ?? 1)}
          </Text>
          <Text
            style={{
              minWidth: 48,
              textAlign: 'right',
              fontSize: 15,
              fontWeight: '700',
              color: p.ratio >= 1 ? theme.accent : theme.text,
            }}
          >
            {percent(p.ratio)}
          </Text>
        </View>
      ))}
    </Field>
  );
}
