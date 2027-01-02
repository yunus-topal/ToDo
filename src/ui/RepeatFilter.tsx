import { useState } from 'react';

import { REPEAT_KINDS, repeatKind, type Recurrence, type RepeatKind } from '../domain/recurrence';
import { Chip } from './controls';

const NAMES: Record<RepeatKind, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  once: 'One-time',
};

type RepeatChoice = {
  kinds: RepeatKind[];
  chosen: RepeatKind[];
  toggle: (kind: RepeatKind) => void;
};

/** Offers the kinds found in `rules`. With a single kind there is nothing to choose. */
export function useRepeatFilter(rules: Recurrence[]): {
  matches: (rule: Recurrence) => boolean;
  choice: RepeatChoice;
} {
  const [picked, setPicked] = useState<RepeatKind[]>([]);
  const used = new Set(rules.map(repeatKind));
  const found = REPEAT_KINDS.filter((k) => used.has(k));
  const kinds = found.length > 1 ? found : [];
  // A picked kind can disappear when its last task is edited.
  const chosen = picked.filter((k) => kinds.includes(k));
  const toggle = (kind: RepeatKind) =>
    setPicked(chosen.includes(kind) ? chosen.filter((k) => k !== kind) : [...chosen, kind]);
  const matches = (rule: Recurrence) =>
    chosen.length === 0 || chosen.some((k) => k === repeatKind(rule));
  return { matches, choice: { kinds, chosen, toggle } };
}

export function RepeatChips({ kinds, chosen, toggle }: RepeatChoice) {
  return kinds.map((kind) => (
    <Chip
      key={kind}
      compact
      label={NAMES[kind]}
      selected={chosen.includes(kind)}
      onPress={() => toggle(kind)}
    />
  ));
}
