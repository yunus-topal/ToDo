import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDay } from '../domain/dates';
import { completionOn, percent, versionOn, type DueTask } from '../domain/tasks';
import { setAmount } from '../state/store';
import { Button, Chip, Input, Row } from './controls';
import { formatAmount, parseAmount } from './numbers';
import { useTheme } from './theme';

export function LogSheet({ item, onClose }: { item: DueTask; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { task, day } = item;
  const target = versionOn(task, day)?.target ?? 1;
  const [text, setText] = useState(item.amount > 0 ? formatAmount(item.amount) : '');
  const amount = text.trim() === '' ? 0 : parseAmount(text);
  const steps = [...new Set([target / 3, target].map((s) => Math.max(1, Math.round(s))))];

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
              {formatDay(day)}, target {formatAmount(target)} {task.unit}
            </Text>
          </View>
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
              {amount === null ? '' : percent(completionOn(task, day, amount))}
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
