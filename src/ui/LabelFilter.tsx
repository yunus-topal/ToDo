import { useState } from 'react';
import { ScrollView } from 'react-native';

import { allLabels, withLabels } from '../domain/labels';
import type { Task } from '../domain/tasks';
import { Chip } from './controls';

type LabelChoice = {
  labels: string[];
  chosen: string[];
  toggle: (label: string) => void;
};

/** The tasks that match the chosen labels, and what `LabelFilter` needs to show the choice. */
export function useLabelFilter(tasks: Task[]): { matching: Task[]; choice: LabelChoice } {
  const [picked, setPicked] = useState<string[]>([]);
  const labels = allLabels(tasks);
  // A picked label can disappear when its last task is edited.
  const chosen = picked.filter((l) => labels.includes(l));
  const toggle = (label: string) =>
    setPicked(chosen.includes(label) ? chosen.filter((l) => l !== label) : [...chosen, label]);
  return { matching: withLabels(tasks, chosen), choice: { labels, chosen, toggle } };
}

export function LabelFilter({ labels, chosen, toggle }: LabelChoice) {
  if (labels.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Lets the chips scroll to the edge of the screen.
      style={{ marginHorizontal: -20, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
    >
      {labels.map((label) => (
        <Chip
          key={label}
          label={label}
          selected={chosen.includes(label)}
          onPress={() => toggle(label)}
        />
      ))}
    </ScrollView>
  );
}
