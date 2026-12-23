// The web build exists only to preview screens during development.
import { isDay, type Day } from '../domain/dates';

export function pickDay(value: Day, onPick: (day: Day) => void) {
  const answer = window.prompt('Date (YYYY-MM-DD)', value);
  if (answer && isDay(answer)) onPick(answer);
}

export function pickTime(value: string, onPick: (time: string) => void) {
  const answer = window.prompt('Time (HH:MM)', value);
  if (answer && /^([01]\d|2[0-3]):[0-5]\d$/.test(answer)) onPick(answer);
}
