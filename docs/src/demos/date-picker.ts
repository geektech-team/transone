import { createComponent, h, type VNode } from 'transone';
import { TuDatePicker, TuDateRangePicker, TuTabs } from 'transone-ui';
import { DemoHost } from './DemoHost';

const MODES = [
  { mode: 'year', title: '年份' },
  { mode: 'month', title: '月份' },
  { mode: 'date', title: '日期' },
  { mode: 'time', title: '时间' },
  { mode: 'datetime', title: '日期时间' },
] as const;
const TABS = MODES.map(({ title }) => ({ title }));

type PickerMode = (typeof MODES)[number]['mode'];
type PickerRange = [string, string];
type PickerValue = string | PickerRange;

interface DemoState<Value extends PickerValue> {
  active: number;
  values: Partial<Record<PickerMode, Value>>;
}

abstract class DatePickerDemo<Value extends PickerValue> extends DemoHost<DemoState<Value>> {
  protected initState(): DemoState<Value> {
    return { active: 2, values: {} };
  }

  protected initStyles(): void {
    super.initStyles();
    this.styleManager.addStyle('tu-demo-date-picker', {
      selector: '.tu-demo.tu-demo--date-picker',
      properties: { overflow: 'visible' },
    });
    this.styleManager.addStyle('tu-demo-date-picker-note', {
      selector: '.tu-demo--date-picker .tu-demo__note',
      properties: { borderRadius: '0 0 11px 11px' },
    });
  }

  protected demoClassName(): string {
    return `${super.demoClassName()} tu-demo--date-picker`;
  }

  protected renderDemo(): VNode {
    const { active, values } = this.state;
    const { mode } = MODES[active];
    const tabs = createComponent({
      component: TuTabs,
      props: { items: TABS, active, equal: true },
      emitters: {
        change: (index) => {
          if (typeof index === 'number' && MODES[index]) this.setState({ active: index });
        },
      },
    }) as unknown as VNode;

    return h('div', { style: { width: '100%' } }, [
      tabs,
      h('div', { style: { marginTop: '12px' } }, [this.renderPicker(mode, values[mode])]),
    ]);
  }

  protected abstract renderPicker(mode: PickerMode, value: Value | undefined): VNode;

  protected updateValue(mode: PickerMode, value: Value): void {
    this.setState({ values: { ...this.state.values, [mode]: value } });
  }

  protected renderNote(): VNode[] {
    const value = this.state.values[MODES[this.state.active].mode];
    if (!value) return [];
    const display = Array.isArray(value) ? value.join(' 至 ') : value;
    return [h('p', { className: 'tu-demo__note' }, [`已确认 ${display}`])];
  }
}

export class DemoDatePicker extends DatePickerDemo<string> {
  protected renderPicker(mode: PickerMode, value: string | undefined): VNode {
    return createComponent({
      component: TuDatePicker,
      key: mode,
      props: { mode, value, placeholder: '选择值' },
      emitters: {
        change: (nextValue) => {
          if (typeof nextValue === 'string') this.updateValue(mode, nextValue);
        },
      },
    }) as unknown as VNode;
  }
}

export class DemoDateRangePicker extends DatePickerDemo<PickerRange> {
  protected renderPicker(mode: PickerMode, value: PickerRange | undefined): VNode {
    return createComponent({
      component: TuDateRangePicker,
      key: mode,
      props: { mode, value, placeholder: '选择范围' },
      emitters: {
        change: (nextValue) => {
          if (!Array.isArray(nextValue)) return;
          const [start, end] = nextValue;
          if (typeof start === 'string' && typeof end === 'string') {
            this.updateValue(mode, [start, end]);
          }
        },
      },
    }) as unknown as VNode;
  }
}
