import { afterEach, describe, expect, it } from 'bun:test';
import { flushSync } from 'transone';
import { TuDatePicker, TuDateRangePicker } from '../lib/components/DatePicker';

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

function selectField(container: HTMLElement, label: string): void {
  const fields = Array.from(
    container.querySelectorAll<HTMLElement>('.tu-date-picker__field')
  );
  const field = fields.find((target) => target.textContent?.includes(label));
  if (!field) throw new Error(`日期选择器缺少${label}字段`);
  click(field);
}

function options(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('.tu-date-picker__option')
  );
}

function optionValue(option: HTMLElement): number {
  return Number.parseInt(option.textContent || '', 10);
}

function selectOption(container: HTMLElement, value: number): void {
  const option = options(container).find(
    (target) => optionValue(target) === value
  );
  if (!option) throw new Error(`日期选择器缺少选项 ${value}`);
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
    expect(container.querySelector('.tu-date-picker__panel')).toBeNull();
    click(element(container, 'trigger'));
    expect(container.querySelector('.tu-date-picker__panel')).toBeNull();
  });

  it.each([
    ['year', ['年']],
    ['month', ['年', '月']],
    ['date', ['年', '月', '日']],
    ['time', ['时', '分']],
    ['datetime', ['年', '月', '日', '时', '分']],
  ] as const)('%s 模式显示对应字段', (mode, labels) => {
    const container = mount(new TuDatePicker({ mode }));
    click(element(container, 'trigger'));
    const fields = Array.from(
      container.querySelectorAll<HTMLElement>('.tu-date-picker__field')
    );

    expect(fields).toHaveLength(labels.length);
    for (const [index, label] of labels.entries()) {
      expect(fields[index].textContent).toContain(label);
    }
  });

  it('确认前保留草稿，确认后回传月份，父级更新 value 后才改变已选值', () => {
    const picker = new TuDatePicker({ mode: 'month', value: '2024-07' });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    selectField(container, '月');
    selectOption(container, 8);
    expect(changes).toEqual([]);
    click(element(container, 'confirm'));
    expect(changes).toEqual(['2024-08']);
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
    selectField(container, '时');
    selectOption(container, 20);
    selectField(container, '分');
    selectOption(container, 45);
    click(element(container, 'confirm'));

    expect(changes).toEqual(['2024-02-29 20:45']);
  });

  it('翻页切换可选年份，确认后回传四位年份', () => {
    const picker = new TuDatePicker({ mode: 'year', value: '2024' });
    const container = mount(picker);
    const changes: unknown[] = [];
    picker.on('change', (value) => changes.push(value));

    click(element(container, 'trigger'));
    expect(options(container).map(optionValue)).toContain(2024);
    click(element(container, 'year-prev'));
    expect(options(container).map(optionValue)).toContain(2014);
    click(element(container, 'year-next'));
    click(element(container, 'year-next'));
    expect(options(container).map(optionValue)).toContain(2034);
    selectOption(container, 2034);
    click(element(container, 'confirm'));

    expect(changes).toEqual(['2034']);
  });

  it.each([
    ['2024-02-29', '年', 2023, '2023-02-28', 28],
    ['2024-03-31', '月', 4, '2024-04-30', 30],
  ] as const)(
    '从 %s 修改%s时按目标月份最后一天收敛',
    (value, label, option, expected, lastDay) => {
      const picker = new TuDatePicker({ mode: 'date', value });
      const container = mount(picker);
      const changes: unknown[] = [];
      picker.on('change', (next) => changes.push(next));

      click(element(container, 'trigger'));
      selectField(container, label);
      selectOption(container, option);
      selectField(container, '日');
      const days = options(container).map(optionValue);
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
    selectField(container, '日');
    selectOption(container, 12);
    click(element(container, 'confirm'));
    expect(element(container, 'title').textContent).toContain('选择结束时间');
    expect(changes).toEqual([]);

    selectField(container, '日');
    selectOption(container, 11);
    click(element(container, 'confirm'));
    expect(element(container, 'title').textContent).toContain('选择结束时间');
    expect(element(container, 'error').textContent).toBeTruthy();
    expect(changes).toEqual([]);

    selectField(container, '日');
    selectOption(container, 12);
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
    selectField(container, '时');
    selectOption(container, 9);
    click(element(container, 'cancel'));
    expect(cancels).toBe(1);
    expect(changes).toEqual([]);

    click(element(container, 'trigger'));
    expect(element(container, 'title').textContent).toContain('选择开始时间');
    click(element(container, 'confirm'));
    expect(element(container, 'title').textContent).toContain('选择结束时间');
    click(element(container, 'cancel'));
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
    selectField(container, '月');
    selectOption(container, 3);
    click(element(container, 'confirm'));
    click(element(container, 'back'));
    expect(element(container, 'title').textContent).toContain('选择开始时间');
    expect(
      container.querySelector('.tu-date-picker__fields')?.textContent
    ).toContain('3月');
    selectField(container, '月');
    selectOption(container, 4);
    click(element(container, 'confirm'));
    click(element(container, 'confirm'));

    expect(changes).toEqual([['2024-04', '2024-06']]);
  });
});
