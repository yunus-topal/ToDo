import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, formatDay } from '../domain/dates';
import { completion, percent, progressText, timeLeft, type DueTask } from '../domain/tasks';
import { setAmount, useAppState } from '../state/store';
import { Button, Chip, Input, Row } from './controls';
import { formatAmount, parseAmount } from '../domain/numbers';
import { LabelPills } from './labels';
import { useTheme } from './theme';

export function LogSheet({ item, onClose }: { item: DueTask; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { amountOf } = useAppState();
  const { task, day, period } = item;
  const target = item.target ?? 1;
  const logged = amountOf(task.id, day);
  const [text, setText] = useState(logged > 0 ? formatAmount(logged) : '');
  const amount = text.trim() === '' ? 0 : parseAmount(text);
  // What the result becomes once this is saved.
  const total = item.amount - logged + (amount ?? 0);
  const sizes = period ? [1, target / 5] : [target / 3, target];
  const steps = [...new Set(sizes.map((s) => Math.max(1, Math.round(s))))];

  const otherDays: string[] = [];
  if (period) {
    for (let d = period.start; d <= period.end; d = addDays(d, 1)) {
      const value = amountOf(task.id, d);
      if (d !== day && value > 0) otherDays.push(`${formatDay(d)}: ${formatAmount(value)}`);
    }
  }

  function save() {
    if (amount === null) return;
    setAmount(task, day, amount);
    onClose();
  }

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ position: 'absolute', inset: 0, backgroundColor: '#0008' }}
        />
        <View
          style={{
            padding: 20,
            paddingBottom: 20 + insets.bottom,
            gap: 16,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            backgroundColor: theme.background,
          }}
        >
          <View style={{ gap: 4 }}>
            <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{task.title}</Text>
            <Text style={{ color: theme.muted, fontSize: 15 }}>
              {period
                ? `${progressText(task, total, target)}, ${timeLeft(period, day)}`
                : `${formatDay(day)}, target ${formatAmount(target)} ${task.unit}`}
            </Text>
            <LabelPills labels={task.labels} />
            {otherDays.length > 0 ? (
              <Text style={{ color: theme.muted, fontSize: 15 }}>
                Already logged on {otherDays.join(', ')}
              </Text>
            ) : null}
          </View>
          {period ? (
            <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>
              Amount for {formatDay(day)}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Input
              autoFocus
              selectTextOnFocus
              accessibilityLabel="Amount"
              keyboardType="decimal-pad"
              placeholder="0"
              value={text}
              onChangeText={setText}
              onSubmitEditing={save}
              style={{ flex: 1, fontSize: 24 }}
            />
            <Text style={{ color: theme.accent, fontSize: 24, fontWeight: '700', minWidth: 84 }}>
              {amount === null ? '' : percent(completion(target, total))}
            </Text>
          </View>
          <Row>
            {steps.map((step) => (
              <Chip
                key={step}
                label={`+${step}`}
                onPress={() => setText(formatAmount((amount ?? 0) + step))}
              />
            ))}
            <Chip label="Clear" onPress={() => setText('')} />
          </Row>
          <Button kind="primary" label="Save" disabled={amount === null} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
