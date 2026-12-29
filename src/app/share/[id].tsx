import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { addDays } from '../../domain/dates';
import { compareResults, type ComparedPerson, type Participant } from '../../domain/sharing';
import { percent } from '../../domain/tasks';
import { syncNow, useAppState } from '../../state/store';
import { compareShare } from '../../sync/sharing';
import { Chip, Row } from '../../ui/controls';
import { Card, CardTitle, Note, Page } from '../../ui/sharing';
import { useTheme } from '../../ui/theme';

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];
/** Also covers the start of a period that ends inside the longest range. */
const DAYS_LOADED = 90 + 366;

export default function CompareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { today } = useAppState();
  const [length, setLength] = useState(30);
  const [participants, setParticipants] = useState<Participant[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let left = false;
    async function load() {
      // Others should see what was just logged here. Without a connection the next line fails too.
      await syncNow();
      const loaded = await compareShare(id, addDays(today, -DAYS_LOADED));
      if (!left) setParticipants(loaded);
    }
    load().catch((e: Error) => {
      if (!left) setError(e.message);
    });
    return () => {
      left = true;
    };
  }, [id, today]);

  if (error) {
    return (
      <Page>
        <Note error>{error}</Note>
      </Page>
    );
  }
  if (!participants) {
    return (
      <Page>
        <Note>Loading…</Note>
      </Page>
    );
  }

  const range = { start: addDays(today, 1 - length), end: today };
  const { people, tasks } = compareResults(participants, range, today);
  return (
    <Page>
      <Row>
        {RANGES.map(({ days, label }) => (
          <Chip
            key={days}
            label={label}
            selected={length === days}
            onPress={() => setLength(days)}
          />
        ))}
      </Row>
      {tasks.length > 1 ? <Scores title="Overall" people={people} /> : null}
      {tasks.map((task) => (
        <Scores key={task.item} title={task.title} people={task.people} />
      ))}
      <Note>
        {people.length === 0
          ? 'This share has ended.'
          : 'Everyone is measured against their own target. A missed day is 0%, and today counts once its target is reached.'}
      </Note>
    </Page>
  );
}

function Scores({ title, people }: { title: string; people: ComparedPerson[] }) {
  const theme = useTheme();
  // All bars in a card share one scale, which goes up to at least 100%.
  const top = Math.max(1, ...people.map((p) => p.summary?.average ?? 0));
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {people.map(({ person, name, me, summary }) => (
        <View key={person} accessible style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: theme.text,
                fontSize: 15,
                fontWeight: me ? '700' : '400',
              }}
            >
              {me ? 'You' : name}
            </Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>
              {summary ? `reached ${summary.reached} of ${summary.count}` : 'no results yet'}
            </Text>
            {summary ? (
              <Text
                style={{
                  minWidth: 44,
                  textAlign: 'right',
                  color: theme.text,
                  fontSize: 15,
                  fontWeight: '700',
                }}
              >
                {percent(summary.average)}
              </Text>
            ) : null}
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.track }}>
            <View
              style={{
                height: 8,
                borderRadius: 4,
                width: `${((summary?.average ?? 0) / top) * 100}%`,
                backgroundColor: theme.accent,
              }}
            />
          </View>
        </View>
      ))}
    </Card>
  );
}
