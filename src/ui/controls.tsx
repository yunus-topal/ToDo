import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from './theme';

export function Button(props: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
}) {
  const theme = useTheme();
  const primary = props.kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: 18,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: primary ? 0 : 1,
        borderColor: theme.border,
        backgroundColor: primary ? theme.accent : theme.card,
        opacity: props.disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{
          fontSize: 16,
          fontWeight: '600',
          color: primary ? theme.onAccent : props.kind === 'danger' ? theme.danger : theme.text,
        }}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export function Chip(props: {
  label: string;
  selected?: boolean;
  /** Color of a dot in front of the label. */
  dot?: string;
  compact?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected ?? false }}
      onPress={props.onPress}
      hitSlop={props.compact ? { top: 4, bottom: 4 } : undefined}
      style={{
        minWidth: 44,
        minHeight: props.compact ? 36 : 44,
        flexDirection: 'row',
        gap: 6,
        paddingHorizontal: 12,
        borderRadius: 22,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        borderColor: props.selected ? theme.accent : theme.border,
        backgroundColor: props.selected ? theme.accent : theme.card,
      }}
    >
      {props.dot ? (
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            // Keeps the dot visible on a selected chip.
            borderWidth: props.selected ? 1 : 0,
            borderColor: theme.onAccent,
            backgroundColor: props.dot,
          }}
        />
      ) : null}
      <Text
        style={{
          fontSize: props.compact ? 14 : 15,
          color: props.selected ? theme.onAccent : theme.text,
        }}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.muted}
      {...props}
      style={[
        {
          minWidth: 0,
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.border,
          backgroundColor: theme.card,
          color: theme.text,
          fontSize: 16,
        },
        props.style,
      ]}
    />
  );
}

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{props.label}</Text>
      {props.children}
      {props.hint ? <Text style={{ color: theme.muted, fontSize: 14 }}>{props.hint}</Text> : null}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}
