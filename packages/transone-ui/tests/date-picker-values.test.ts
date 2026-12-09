import { describe, expect, it } from 'bun:test';
import {
  currentDatePickerSelection,
  datePickerColumns,
  datePickerOptions,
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

  it('generates wheel options and selected indices for the whole calendar range', () => {
    const selection = parseDatePickerValue('2024-02-29 08:05', 'datetime')!;
    const years = datePickerOptions('year', selection);
    expect(years).toHaveLength(201);
    expect(years[0]).toEqual({ value: 1900, label: '1900' });
    expect(years[200]).toEqual({ value: 2100, label: '2100' });
    const columns = datePickerColumns('datetime', selection);
    expect(columns.map(({ options }) => options.length)).toEqual([
      201, 12, 29, 24, 60,
    ]);
    expect(columns.map(({ index }) => index)).toEqual([124, 1, 28, 8, 5]);
    expect(columns.map(({ index, options }) => options[index].label)).toEqual([
      '2024',
      '02',
      '29',
      '08',
      '05',
    ]);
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
