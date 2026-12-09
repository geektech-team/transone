import { afterEach, describe, expect, it } from 'bun:test';
import { flushSync } from 'transone';
import { TuDatePicker, TuDateRangePicker } from '../lib/components/DatePicker';
import type { DatePickerPart } from '../lib/components/date-picker-values';

const disposers: Array<() => void> = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.head.innerHTML = '';
});

function mount(component: TuDatePicker | TuDateRangePicker): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  disposers.push(() => {
    component.unmount();
    container.remove();
  });
  component.mount(container);
  return container;
}

function element(container: HTMLElement, part: string): HTMLElement {
  const target = container.querySelector<HTMLElement>(
    `.tu-date-picker__${part}`
  );
  if (!target) throw new Error(`日期选择器缺少 ${part}`);
  return target;
}

function click(target: HTMLElement): void {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  flushSync();
}

function column(container: HTMLElement, part: DatePickerPart): HTMLElement {
  const target = container.querySelector<HTMLElement>(
    `.tu-date-picker__wheel-column[data-part="${part}"]`
  );
  if (!target) throw new Error(`日期选择器缺少滚轮列 ${part}`);
  return target;
}

function options(container: HTMLElement, part: DatePickerPart): HTMLElement[] {
  return Array.from(
    column(container, part).querySelectorAll<HTMLElement>(
      '.tu-date-picker__wheel-option'
    )
  );
}

function optionValue(option: HTMLElement): number {
  return Number.parseInt(option.textContent || '', 10);
}

function selectOption(
  container: HTMLElement,
  part: DatePickerPart,
  value: number
): void {
  const option = options(container, part).find(
    (target) => optionValue(target) === value
  );
  if (!option) throw new Error(`日期选择器 ${part} 列缺少选项 ${value}`);
  click(option);
}

describe('TuDatePicker', () => {
  it('兼容小程序字符串形式的禁用属性', () => {
    const picker = new TuDatePicker({
      disabled: 'false' as unknown as boolean,
    });
    const container = mount(picker);
    click(element(container, 'trigger'));
    expect(element(container, 'title').textContent).toBe('选择时间');

    picker.setProps({ disabled: 'true' as unknown as boolean });
    flushSync();
    expect(container.querySelector('.tu-date-picker__panel--open')).toBeNull();
    expect(container.querySelector('.tu-date-picker__backdrop')).toBeNull();
    click(element(container, 'trigger'));
    expect(container.querySelector('.tu-date-picker__panel--open')).toBeNull();
    expect(container.querySelector('.tu-date-picker__backdrop')).toBeNull();
  });

  it.each([
    ['year', ['year']],
    ['month', ['year', 'month']],
    ['date', ['year', 'month', 'day']],
    ['time', ['hour', 'minute']],
    ['datetime', ['year', 'month', 'day', 'hour', 'minute']],
  ] as const)('%s 模式按顺序显示对应滚轮列', (mode, parts) => {
    const container = mount(new TuDatePicker({ mode }));
    click(element(container, 'trigger'));
    const columns = Array.from(
      container.querySelectorAll<HTMLElement>('.tu-date-picker__wheel-column')
    );

    expect(columns.map((item) => item.dataset.part)).toEqual([...parts]);
  });

  it('确认前保留草稿，确认后回传月份，父级更新 value 后才改变已选值', () => {
    const picker = new TuDatePicker({ mode: 'month', value: '2024-07' });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    selectOption(container, 'month', 8);
    expect(changes).toEqual([]);
    const confirm = element(container, 'confirm');
    confirm.focus();
    click(confirm);
    expect(changes).toEqual(['2024-08']);
    expect(document.activeElement).toBe(element(container, 'trigger'));
    expect(element(container, 'trigger').textContent).toContain('2024-07');

    picker.setProps({ value: '2024-08' });
    flushSync();
    expect(element(container, 'trigger').textContent).toContain('2024-08');
  });

  it('日期时间同时确认日期与分钟，回传本地日期时间字符串', () => {
    const picker = new TuDatePicker({
      mode: 'datetime',
      value: '2024-02-29 08:15',
    });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    selectOption(container, 'hour', 20);
    selectOption(container, 'minute', 45);
    click(element(container, 'confirm'));

    expect(changes).toEqual(['2024-02-29 20:45']);
  });

  it('键盘可调整小时并跳到分钟的最后一项', async () => {
    const picker = new TuDatePicker({ mode: 'time', value: '08:15' });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    await Promise.resolve();
    column(container, 'hour').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })
    );
    flushSync();
    column(container, 'minute').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true })
    );
    flushSync();
    click(element(container, 'confirm'));

    expect(changes).toEqual(['09:59']);
  });

  it('连续滚轮覆盖 1900 至 2100 年，确认后回传四位年份', () => {
    const picker = new TuDatePicker({ mode: 'year', value: '2024' });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    const years = options(container, 'year').map(optionValue);
    expect(years).toHaveLength(201);
    expect(years[0]).toBe(1900);
    expect(years[years.length - 1]).toBe(2100);
    selectOption(container, 'year', 1900);
    click(element(container, 'confirm'));

    expect(changes).toEqual(['1900']);
  });

  it.each([
    ['2024-02-29', 'year', 2023, '2023-02-28', 28],
    ['2024-03-31', 'month', 4, '2024-04-30', 30],
  ] as const)(
    '从 %s 修改%s时按目标月份最后一天收敛',
    (value, part, option, expected, lastDay) => {
      const picker = new TuDatePicker({ mode: 'date', value });
      const container = mount(picker);
      const changes: unknown[] = [];
      picker.on('change', (next) => changes.push(next));

      click(element(container, 'trigger'));
      selectOption(container, part, option);
      const days = options(container, 'day').map(optionValue);
      expect(days).toHaveLength(lastDay);
      expect(days[days.length - 1]).toBe(lastDay);
      click(element(container, 'confirm'));
      expect(changes).toEqual([expected]);
    }
  );
});

describe('TuDateRangePicker', () => {
  it('先选开始再选结束，拒绝逆序并接受相同的开始和结束值', () => {
    const picker = new TuDateRangePicker({
      mode: 'date',
      value: ['2024-03-10', '2024-03-15'],
    });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    expect(element(container, 'title').textContent).toContain('选择开始时间');
    selectOption(container, 'day', 12);
    click(element(container, 'confirm'));
    expect(element(container, 'title').textContent).toContain('选择结束时间');
    expect(changes).toEqual([]);

    selectOption(container, 'day', 11);
    click(element(container, 'confirm'));
    expect(element(container, 'title').textContent).toContain('选择结束时间');
    expect(element(container, 'error').textContent).toBeTruthy();
    expect(changes).toEqual([]);

    selectOption(container, 'day', 12);
    click(element(container, 'confirm'));
    expect(changes).toEqual([['2024-03-12', '2024-03-12']]);
    expect(element(container, 'trigger').textContent).toContain('2024-03-10');

    picker.setProps({ value: ['2024-03-12', '2024-03-12'] });
    flushSync();
    expect(element(container, 'trigger').textContent).toContain('2024-03-12');
  });

  it('任一步均可取消，重新打开从开始时间选择且不保留上次草稿', () => {
    const picker = new TuDateRangePicker({
      mode: 'time',
      value: ['08:15', '10:30'],
    });
    const container = mount(picker);
    const changes: unknown[] = [];
    let cancels = 0;
    picker.on('change', (value) => changes.push(value));
    picker.on('cancel', () => cancels++);

    click(element(container, 'trigger'));
    selectOption(container, 'hour', 9);
    click(element(container, 'cancel'));
    expect(cancels).toBe(1);
    expect(changes).toEqual([]);

    click(element(container, 'trigger'));
    expect(element(container, 'title').textContent).toContain('选择开始时间');
    click(element(container, 'confirm'));
    expect(element(container, 'title').textContent).toContain('选择结束时间');
    expect(element(container, 'panel--open')).toBeTruthy();
    click(element(container, 'backdrop'));
    expect(container.querySelector('.tu-date-picker__panel--open')).toBeNull();
    expect(container.querySelector('.tu-date-picker__backdrop')).toBeNull();
    expect(cancels).toBe(2);
    expect(changes).toEqual([]);

    click(element(container, 'trigger'));
    expect(element(container, 'title').textContent).toContain('选择开始时间');
    click(element(container, 'confirm'));
    click(element(container, 'confirm'));
    expect(changes).toEqual([['08:15', '10:30']]);
  });

  it('从结束时间返回时保留开始时间草稿，可修改后继续', () => {
    const picker = new TuDateRangePicker({
      mode: 'month',
      value: ['2024-01', '2024-06'],
    });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    selectOption(container, 'month', 3);
    click(element(container, 'confirm'));
    click(element(container, 'back'));
    expect(element(container, 'title').textContent).toContain('选择开始时间');
    const selected = options(container, 'month').find((option) =>
      option.classList.contains('tu-date-picker__wheel-option--selected')
    );
    expect(selected && optionValue(selected)).toBe(3);
    selectOption(container, 'month', 4);
    click(element(container, 'confirm'));
    click(element(container, 'confirm'));

    expect(changes).toEqual([['2024-04', '2024-06']]);
  });
});
