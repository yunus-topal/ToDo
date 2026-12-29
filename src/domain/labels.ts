import type { Task } from './tasks';

/** Every label in use, in alphabetical order. */
export function allLabels(tasks: Task[]): string[] {
  return [...new Set(tasks.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b));
}

/** Tasks with at least one of the chosen labels, or all tasks when none is chosen. */
export function withLabels(tasks: Task[], chosen: string[]): Task[] {
  return chosen.length === 0
    ? tasks
    : tasks.filter((t) => t.labels.some((l) => chosen.includes(l)));
}

/** Adds a typed label. "health" becomes "Health" when that one is already known. */
export function addLabel(labels: string[], text: string, known: string[]): string[] {
  const typed = text.trim().replace(/\s+/g, ' ');
  if (typed === '') return labels;
  const same = (l: string) => l.toLowerCase() === typed.toLowerCase();
  const label = labels.find(same) ?? known.find(same) ?? typed;
  return labels.includes(label) ? labels : [...labels, label];
}
