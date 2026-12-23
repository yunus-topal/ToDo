import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { atTime, toDay, type Day } from '../domain/dates';

export function pickDay(value: Day, onPick: (day: Day) => void) {
  DateTimePickerAndroid.open({
    mode: 'date',
    value: atTime(value, '12:00'),
    onValueChange: (_event, date) => onPick(toDay(date)),
  });
}

export function pickTime(value: string, onPick: (time: string) => void) {
  DateTimePickerAndroid.open({
    mode: 'time',
    is24Hour: true,
    value: atTime(toDay(new Date()), value),
    onValueChange: (_event, date) =>
      onPick(
        `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
      ),
  });
}
