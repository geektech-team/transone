import { describe, expect, it } from 'bun:test';
import {
  currentDatePickerSelection,
  datePickerOptions,
  datePickerPartLabel,
  datePickerParts,
  formatDatePickerValue,
  parseDatePickerValue,
  setDatePickerPart,
  type TuDatePickerMode,
} from '../lib/components/date-picker-values';

describe('date picker values', () => {
  it.each([
    ['year', '2024', ['year']],
    ['month', '2024-02', ['year', 'month']],
    ['date', '2024-02-29', ['year', 'month', 'day']],
    ['time', '00:59', ['hour', 'minute']],
    [
      'datetime',
      '2000-02-29 23:59',
      ['year', 'month', 'day', 'hour', 'minute'],
    ],
  ] as const)('round-trips canonical %s values', (mode, value, parts) => {
    const selection = parseDatePickerValue(value, mode);
    expect(selection).toBeDefined();
    expect(formatDatePickerValue(selection!, mode)).toBe(value);
    expect(datePickerParts(mode)).toEqual([...parts]);
  });

  it.each([
    ['year', undefined],
    ['year', '1899'],
    ['year', '2101'],
    ['month', ' 2024-01'],
    ['month', '2024-13'],
    ['date', '1900-02-29'],
    ['date', '2100-02-29'],
    ['date', '2024-04-31'],
    ['date', '2024-01-00'],
    ['date', '2024-1-02'],
    ['date', '2024-01-02\n'],
    ['time', '24:00'],
    ['time', '00:60'],
    ['time', '3:05'],
    ['datetime', '2024-02-29T00:00'],
    ['datetime', '2024-02-29 00:00:00'],
  ] as const)(
    'rejects invalid or noncanonical %s values: %j',
    (mode, value) => {
      expect(parseDatePickerValue(value, mode)).toBeUndefined();
    }
  );

  it('clamps the day after year and month changes without mutating the selection', () => {
    const leapDay = parseDatePickerValue('2024-02-29', 'date')!;
    const january = parseDatePickerValue('2024-01-31', 'date')!;

    expect(
      formatDatePickerValue(setDatePickerPart(leapDay, 'year', 2025), 'date')
    ).toBe('2025-02-28');
    expect(
      formatDatePickerValue(setDatePickerPart(january, 'month', 2), 'date')
    ).toBe('2024-02-29');
    expect(january.day).toBe(31);
    expect(leapDay.day).toBe(29);
  });

  it('generates options for the selected calendar month, time, and year page', () => {
    const selection = parseDatePickerValue('2024-02-29 08:05', 'datetime')!;
    expect(
      datePickerOptions('year', selection, 2020).map(({ value }) => value)
    ).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029]);
    expect(datePickerOptions('year', selection, 2100)).toEqual([
      { value: 2100, label: '2100' },
    ]);
    expect(datePickerOptions('month', selection, 2020)).toHaveLength(12);
    const days = datePickerOptions('day', selection, 2020);
    expect(days).toHaveLength(29);
    expect(days[28]).toEqual({ value: 29, label: '29' });
    expect(datePickerOptions('hour', selection, 2020)).toHaveLength(24);
    expect(datePickerOptions('minute', selection, 2020)).toHaveLength(60);
    expect(datePickerPartLabel('hour', selection)).toBe('8时');
    expect(datePickerPartLabel('minute', selection)).toBe('5分');
  });

  it('reads the current local selection in all five modes', () => {
    const selection = currentDatePickerSelection();
    const modes: TuDatePickerMode[] = [
      'year',
      'month',
      'date',
      'time',
      'datetime',
    ];
    for (const mode of modes) {
      expect(
        parseDatePickerValue(formatDatePickerValue(selection, mode), mode)
      ).toBeDefined();
    }
  });
});
