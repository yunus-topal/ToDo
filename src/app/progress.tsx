import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, formatRange, type Day } from '../domain/dates';
import {
  barLabel,
  chartBars,
  progressIn,
  type Bar,
  type BarSize,
  type Result,
  type Summary,
  type TaskProgress,
} from '../domain/progress';
import { describe, type Period } from '../domain/recurrence';
import { currentVersion, percent, progressText, timeLeft } from '../domain/tasks';
import { useAppState } from '../state/store';
import { BarChart } from '../ui/BarChart';
import { Chip, Row } from '../ui/controls';
import { LabelFilter, useLabelFilter } from '../ui/LabelFilter';
import { LabelDots } from '../ui/labels';
import { pickDay } from '../ui/pickers';
import { useTheme } from '../ui/theme';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: 'Year' },
];

export default function ProgressScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { tasks, today, amountOf } = useAppState();
  const { matching, choice } = useLabelFilter(tasks);
  const [length, setLength] = useState(30);
  /** Set when the user picks their own dates. */
  const [custom, setCustom] = useState<Period | null>(null);

  const range = custom ?? { start: addDays(today, 1 - length), end: today };
  const progress = progressIn(matching, range, today, amountOf);

  // Picking a day beyond the other end moves that end along.
  const pickStart = () =>
    pickDay(range.start, (day) => {
      const start = earlier(day, today);
      setCustom({ start, end: start > range.end ? start : range.end });
    });
  const pickEnd = () =>
    pickDay(range.end, (day) => {
      const end = earlier(day, today);
      setCustom({ start: earlier(range.start, end), end });
    });

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 20 + insets.bottom }}>
      <Row>
        {RANGES.map(({ days, label }) => (
          <Chip
            key={days}
            label={label}
            selected={!custom && length === days}
            onPress={() => {
              setCustom(null);
              setLength(days);
            }}
          />
        ))}
        <Chip label="Dates" selected={custom !== null} onPress={() => setCustom(range)} />
      </Row>
      {custom ? (
        <Row>
          <Chip label={`From ${dayText(range.start)}`} onPress={pickStart} />
          <Chip label={`To ${dayText(range.end)}`} onPress={pickEnd} />
        </Row>
      ) : null}
      <LabelFilter {...choice} />

      {progress.total ? <Total total={progress.total} range={range} /> : null}
      {progress.tasks.map((item) => (
        <TaskCard
          key={`${item.task?.id ?? 'once'} ${range.start} ${range.end}`}
          item={item}
          today={today}
        />
      ))}
      {progress.tasks.length === 0 ? (
        <Text style={{ color: theme.muted, fontSize: 16, paddingVertical: 24 }}>
          {tasks.length === 0
            ? 'Your progress shows up here once you have tasks.'
            : 'Nothing was due in this time.'}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const earlier = (a: Day, b: Day) => (a < b ? a : b);
/** With the year, because a custom range can go back further than one. */
const dayText = (day: Day) => `${formatRange(day, day)} ${day.slice(0, 4)}`;

function rangeText({ start, end }: Period): string {
  return start.slice(0, 4) === end.slice(0, 4)
    ? formatRange(start, end)
    : `${dayText(start)} to ${dayText(end)}`;
}

function Total({ total, range }: { total: Summary; range: Period }) {
  const theme = useTheme();
  return (
    <View style={{ paddingVertical: 8 }}>
      <Text style={{ color: theme.text, fontSize: 40, fontWeight: '800' }}>
        {percent(total.average)}
      </Text>
      <Text style={{ color: theme.text, fontSize: 16 }}>
        average completion, {rangeText(range)}
      </Text>
      <Text style={{ color: theme.muted, fontSize: 15, marginTop: 4 }}>
        {countsText(total)}. Every task counts equally.
      </Text>
    </View>
  );
}

function TaskCard({ item, today }: { item: TaskProgress; today: Day }) {
  const theme = useTheme();
  const { task, settled, open, summary } = item;
  const { size, bars } = chartBars(settled);
  const title = task?.title ?? 'One-off tasks';
  const muted = { color: theme.muted, fontSize: 14 } as const;
  return (
    <View
      style={{
        padding: 16,
        gap: 4,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.card,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flexShrink: 1, color: theme.text, fontSize: 17, fontWeight: '600' }}>
            {title}
          </Text>
          <LabelDots labels={task?.labels ?? []} />
        </View>
        {summary ? (
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700' }}>
            {percent(summary.average)}
          </Text>
        ) : null}
      </View>
      {task ? (
        <Text style={muted}>
          {describe(currentVersion(task).recurrence)}
          {task.archivedOn === null ? '' : ', archived'}
        </Text>
      ) : null}
      {summary ? <Text style={muted}>{countsText(summary)}</Text> : null}
      {open ? <Text style={muted}>{openText(open, today)}</Text> : null}
      {bars.length > 1 ? (
        <>
          <BarChart
            title={title}
            bars={bars}
            describeBar={(bar) => describeBar(bar, size, task === null)}
          />
          {size !== 'result' ? (
            <Text style={muted}>Each bar is the average of a {size}.</Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function countsText({ count, reached, missed }: Summary): string {
  return `Reached ${reached} of ${count}, missed ${missed}`;
}

/** Such as "2 of 5 visits", or "done" for a task without a target. */
function amountText({ task, target, amount }: Result): string {
  if (target === null) return amount > 0 ? 'done' : 'not done';
  return progressText(task, amount, target);
}

function openText(open: Result, today: Day): string {
  if (open.start === open.end) return `Today is still open: ${amountText(open)}`;
  return `Still open: ${amountText(open)}, ${timeLeft(open, today)}`;
}

function describeBar(bar: Bar, size: BarSize, named: boolean): string {
  const { results, ratio } = bar;
  if (size !== 'result') {
    const reached = results.filter((r) => r.ratio >= 1).length;
    return `${barLabel(bar)}: ${percent(ratio)} on average, reached ${reached} of ${results.length}`;
  }
  const [result] = results;
  const name = named ? `${result.task.title}, ` : '';
  const score = result.target === null ? '' : `, ${percent(ratio)}`;
  return `${name}${barLabel(bar)}: ${amountText(result)}${score}`;
}
