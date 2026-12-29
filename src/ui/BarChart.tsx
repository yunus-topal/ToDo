import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { barLabel, type Bar } from '../domain/progress';
import { percent } from '../domain/tasks';
import { useTheme } from './theme';

const HEIGHT = 96;
const AXIS_WIDTH = 40;

/** Two one-off tasks can share a day, so the day alone isn't enough. */
const keyOf = (bar: Bar) => `${bar.start} ${bar.results[0].task.id}`;

/** Completion over time, with a line at 100%. Tapping a bar shows `describeBar` for it. */
export function BarChart(props: { title: string; bars: Bar[]; describeBar: (bar: Bar) => string }) {
  const theme = useTheme();
  const { title, bars, describeBar } = props;
  const [selected, setSelected] = useState<string | null>(null);
  const top = Math.max(1, ...bars.map((b) => b.ratio));
  const chosen = bars.find((b) => keyOf(b) === selected);
  const axisText = { color: theme.muted, fontSize: 12 } as const;
  const targetY = HEIGHT * (1 - 1 / top);

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', height: HEIGHT, marginTop: 8 }}>
        <View style={{ width: AXIS_WIDTH }}>
          {/* The highest value is labelled only when it stays clear of the 100% label. */}
          {targetY > 16 ? (
            <Text style={[axisText, { position: 'absolute', top: -8 }]}>{percent(top)}</Text>
          ) : null}
          <Text style={[axisText, { position: 'absolute', top: targetY - 8 }]}>100%</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              borderBottomWidth: 1,
              borderColor: theme.border,
            }}
          >
            {bars.map((bar) => {
              const key = keyOf(bar);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={`${title}, ${describeBar(bar)}`}
                  accessibilityState={{ selected: key === selected }}
                  onPress={() => setSelected(key === selected ? null : key)}
                  style={{
                    flex: 1,
                    paddingHorizontal: 1,
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                  }}
                >
                  <View
                    style={{
                      width: '100%',
                      maxWidth: 28,
                      // A missed day keeps a stub, so it doesn't look like a day without data.
                      height: Math.max(2, (HEIGHT * bar.ratio) / top),
                      borderTopLeftRadius: 4,
                      borderTopRightRadius: 4,
                      backgroundColor: bar.ratio > 0 ? theme.accent : theme.muted,
                      opacity: chosen && chosen !== bar ? 0.4 : 1,
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: targetY,
              left: 0,
              right: 0,
              height: 1,
              backgroundColor: theme.text,
              opacity: 0.35,
            }}
          />
        </View>
      </View>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', marginLeft: AXIS_WIDTH }}
      >
        <Text style={axisText}>{barLabel(bars[0])}</Text>
        <Text style={axisText}>{barLabel(bars[bars.length - 1])}</Text>
      </View>
      <Text style={{ color: chosen ? theme.text : theme.muted, fontSize: 14 }}>
        {chosen ? describeBar(chosen) : 'Tap a bar for details'}
      </Text>
    </View>
  );
}
