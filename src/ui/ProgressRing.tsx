import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { percent } from '../domain/tasks';
import { useTheme } from './theme';

const SIZE = 42;
const STROKE = 4;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** Fills up to 100% and is solid from there on. `tick` shows a tick instead of the percentage. */
export function ProgressRing({ ratio, tick }: { ratio: number; tick: boolean }) {
  const theme = useTheme();
  const reached = ratio >= 1;
  const text = tick ? (reached ? '✓' : '') : percent(ratio);
  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeWidth={STROKE}
          stroke={reached ? theme.accent : theme.track}
          fill={reached ? theme.accent : 'none'}
        />
        {ratio > 0 && !reached ? (
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE}
            stroke={theme.accent}
            fill="none"
            strokeDasharray={[LENGTH * ratio, LENGTH]}
            // Starts at the top instead of on the right.
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        ) : null}
      </Svg>
      <Text
        // The ring can't grow with the system's text size.
        allowFontScaling={false}
        numberOfLines={1}
        style={{
          color: reached ? theme.onAccent : theme.text,
          fontSize: tick ? 18 : text.length > 4 ? 10 : 12,
          fontWeight: '700',
        }}
      >
        {text}
      </Text>
    </View>
  );
}
