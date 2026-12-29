import { useState } from 'react';
import { ScrollView } from 'react-native';

import { allLabels, colorOf, withLabels } from '../domain/labels';
import type { Task } from '../domain/tasks';
import { useAppState } from '../state/store';
import { Chip } from './controls';
import { useLabelPalette } from './theme';

type LabelChoice = {
  labels: string[];
  chosen: string[];
  toggle: (label: string) => void;
};

/** The tasks that match the chosen labels, and what `LabelChips` needs to show the choice. */
export function useLabelFilter(tasks: Task[]): { matching: Task[]; choice: LabelChoice } {
  const [picked, setPicked] = useState<string[]>([]);
  const labels = allLabels(tasks);
  // A picked label can disappear when its last task is edited.
  const chosen = picked.filter((l) => labels.includes(l));
  const toggle = (label: string) =>
    setPicked(chosen.includes(label) ? chosen.filter((l) => l !== label) : [...chosen, label]);
  return { matching: withLabels(tasks, chosen), choice: { labels, chosen, toggle } };
}

export function LabelChips({ labels, chosen, toggle }: LabelChoice) {
  const { labelColors } = useAppState();
  const palette = useLabelPalette();
  return labels.map((label) => (
    <Chip
      key={label}
      compact
      label={label}
      dot={palette[colorOf(label, labelColors)]}
      selected={chosen.includes(label)}
      onPress={() => toggle(label)}
    />
  ));
}

/** One line of filters that scrolls sideways, up to the edges of the screen. */
export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -20, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
    >
      {children}
    </ScrollView>
  );
}

export function LabelFilter(choice: LabelChoice) {
  if (choice.labels.length === 0) return null;
  return (
    <FilterBar>
      <LabelChips {...choice} />
    </FilterBar>
  );
}
