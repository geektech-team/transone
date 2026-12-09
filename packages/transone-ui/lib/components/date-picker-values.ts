export type TuDatePickerMode = 'year' | 'month' | 'date' | 'time' | 'datetime';
export type DatePickerPart = 'year' | 'month' | 'day' | 'hour' | 'minute';
export type DatePickerSelection = Record<DatePickerPart, number>;

export interface DatePickerWheelColumn {
  part: DatePickerPart;
  label: string;
  index: number;
  options: Array<{ value: number; label: string }>;
}

export const DATE_PICKER_MIN_YEAR = 1900;
export const DATE_PICKER_MAX_YEAR = 2100;

const modeParts: Record<TuDatePickerMode, readonly DatePickerPart[]> = {
  year: ['year'],
  month: ['year', 'month'],
  date: ['year', 'month', 'day'],
  time: ['hour', 'minute'],
  datetime: ['year', 'month', 'day', 'hour', 'minute'],
};

const partUnits: Record<DatePickerPart, string> = {
  year: '年',
  month: '月',
  day: '日',
  hour: '时',
  minute: '分',
};

const daysPerMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function daysInMonth(year: number, month: number): number {
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return month === 2 && isLeapYear ? 29 : daysPerMonth[month - 1];
}

export function datePickerParts(mode: TuDatePickerMode): DatePickerPart[] {
  return [...modeParts[mode]];
}

export function parseDatePickerValue(
  value: string | undefined,
  mode: TuDatePickerMode
): DatePickerSelection | undefined {
  const parts = modeParts[mode];
  const fields = value?.match(/\d+/g);
  if (!fields || fields.length !== parts.length) return undefined;

  const selection: DatePickerSelection = {
    year: DATE_PICKER_MIN_YEAR,
    month: 1,
    day: 1,
    hour: 0,
    minute: 0,
  };
  for (const [index, part] of parts.entries()) {
    selection[part] = Number(fields[index]);
  }
  const { year, month, day, hour, minute } = selection;
  if (
    year < DATE_PICKER_MIN_YEAR ||
    year > DATE_PICKER_MAX_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour > 23 ||
    minute > 59 ||
    formatDatePickerValue(selection, mode) !== value
  ) {
    return undefined;
  }
  return selection;
}

export function currentDatePickerSelection(): DatePickerSelection {
  const now = new Date();
  const year = Math.min(
    DATE_PICKER_MAX_YEAR,
    Math.max(DATE_PICKER_MIN_YEAR, now.getFullYear())
  );
  const month = now.getMonth() + 1;
  return {
    year,
    month,
    day: Math.min(now.getDate(), daysInMonth(year, month)),
    hour: now.getHours(),
    minute: now.getMinutes(),
  };
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatDatePickerValue(
  selection: DatePickerSelection,
  mode: TuDatePickerMode
): string {
  const year = String(selection.year).padStart(4, '0');
  const month = `${year}-${twoDigits(selection.month)}`;
  const date = `${month}-${twoDigits(selection.day)}`;
  const time = `${twoDigits(selection.hour)}:${twoDigits(selection.minute)}`;
  switch (mode) {
    case 'year':
      return year;
    case 'month':
      return month;
    case 'date':
      return date;
    case 'time':
      return time;
    case 'datetime':
      return `${date} ${time}`;
  }
}

export function setDatePickerPart(
  selection: DatePickerSelection,
  part: DatePickerPart,
  value: number
): DatePickerSelection {
  return clampDatePickerDay({ ...selection, [part]: value });
}

export function clampDatePickerDay(
  selection: DatePickerSelection
): DatePickerSelection {
  return {
    ...selection,
    day: Math.min(selection.day, daysInMonth(selection.year, selection.month)),
  };
}

function wheelOptions(first: number, last: number, pad = false) {
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const value = first + index;
    return { value, label: pad ? twoDigits(value) : String(value) };
  });
}

const optionsByPart = {
  year: wheelOptions(DATE_PICKER_MIN_YEAR, DATE_PICKER_MAX_YEAR),
  month: wheelOptions(1, 12, true),
  day: wheelOptions(1, 31, true),
  hour: wheelOptions(0, 23, true),
  minute: wheelOptions(0, 59, true),
};

export function datePickerOptions(
  part: DatePickerPart,
  selection: DatePickerSelection
): Array<{ value: number; label: string }> {
  const options = optionsByPart[part];
  return part === 'day'
    ? options.slice(0, daysInMonth(selection.year, selection.month))
    : options;
}

export function datePickerColumns(
  mode: TuDatePickerMode,
  selection: DatePickerSelection
): DatePickerWheelColumn[] {
  return datePickerParts(mode).map((part) => {
    const options = datePickerOptions(part, selection);
    return {
      part,
      label: partUnits[part],
      index: options.findIndex((option) => option.value === selection[part]),
      options,
    };
  });
}
