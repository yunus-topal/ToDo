import { Pressable, Text, View } from 'react-native';

import { colorOf, LABEL_COLORS, type LabelColor } from '../domain/labels';
import { useAppState } from '../state/store';
import { useLabelPalette, useTheme } from './theme';

/** Small dots, for places without room for the names. */
export function LabelDots({ labels }: { labels: string[] }) {
  const { labelColors } = useAppState();
  const palette = useLabelPalette();
  if (labels.length === 0) return null;
  return (
    <View
      accessible
      accessibilityLabel={`Labels: ${labels.join(', ')}`}
      style={{ flexDirection: 'row', gap: 4 }}
    >
      {labels.map((label) => (
        <Dot key={label} color={palette[colorOf(label, labelColors)]} />
      ))}
    </View>
  );
}

export function LabelPills({ labels }: { labels: string[] }) {
  const theme = useTheme();
  const { labelColors } = useAppState();
  const palette = useLabelPalette();
  if (labels.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {labels.map((label) => (
        <View
          key={label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: palette[colorOf(label, labelColors)],
          }}
        >
          <Dot color={palette[colorOf(label, labelColors)]} />
          <Text style={{ color: theme.text, fontSize: 13 }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Dot({ color }: { color: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

export function ColorPicker(props: {
  label: string;
  color: LabelColor;
  onPick: (color: LabelColor) => void;
}) {
  const theme = useTheme();
  const palette = useLabelPalette();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: theme.muted, fontSize: 14 }}>Color of {props.label}</Text>
      <View style={{ flexDirection: 'row', marginHorizontal: -4 }}>
        {LABEL_COLORS.map((color) => (
          <Pressable
            key={color}
            accessibilityRole="radio"
            accessibilityLabel={`${color} for ${props.label}`}
            accessibilityState={{ checked: color === props.color }}
            onPress={() => props.onPick(color)}
            style={{
              flex: 1,
              maxWidth: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                padding: 3,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: color === props.color ? theme.text : 'transparent',
              }}
            >
              <View
                style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: palette[color] }}
              />
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
