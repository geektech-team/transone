import { Component, createComponent, each, h, type VNode } from 'transone';
import {
  clampDatePickerDay,
  currentDatePickerSelection,
  datePickerColumns,
  formatDatePickerValue,
  parseDatePickerValue,
  setDatePickerPart,
  type DatePickerSelection,
  type DatePickerWheelColumn,
  type TuDatePickerMode,
} from './date-picker-values';
import { DatePickerWheels, readDatePickerWheels } from './DatePickerWheels';

export type { TuDatePickerMode } from './date-picker-values';

interface DatePickerCommonProps {
  /** 选择粒度，默认 date。 */
  mode?: TuDatePickerMode;
  placeholder?: string;
  disabled?: boolean;
}

export interface TuDatePickerProps extends DatePickerCommonProps {
  /** 当前值，由父级维护。 */
  value?: string;
}

export interface TuDateRangePickerProps extends DatePickerCommonProps {
  /** 当前范围，由父级维护。 */
  value?: [string, string];
}

interface DatePickerControlProps extends Omit<
  DatePickerCommonProps,
  'disabled'
> {
  start?: string;
  end?: string;
  range?: 'range';
  disabled?: boolean | 'true' | 'false';
}

interface DatePickerState {
  step: 0 | 1 | 2;
  useWebLayout: boolean;
  draftMode: TuDatePickerMode;
  selection: DatePickerSelection;
  draftStart: string;
  columns: DatePickerWheelColumn[];
  indices: number[];
  error: string;
}

function datePickerDraft(
  mode: TuDatePickerMode,
  selection: DatePickerSelection
): Pick<DatePickerState, 'selection' | 'columns' | 'indices' | 'error'> {
  const columns = datePickerColumns(mode, selection);
  return {
    selection,
    columns,
    indices: columns.map((column) => column.index),
    error: '',
  };
}

class DatePickerControl extends Component<
  DatePickerControlProps,
  DatePickerState
> {
  protected initState(): DatePickerState {
    return {
      step: 0,
      useWebLayout: false,
      draftMode: 'date',
      selection: { year: 2000, month: 1, day: 1, hour: 0, minute: 0 },
      draftStart: '',
      columns: [],
      indices: [],
      error: '',
    };
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-date-picker', {
      selector: '.tu-date-picker',
      properties: {
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        fontFamily: 'system-ui, -apple-system, "PingFang SC", sans-serif',
        fontSize: '14px',
        position: 'relative',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-date-picker-button', {
      selector: '.tu-date-picker__button',
      properties: {
        background: 'var(--tu-background, #f7f8fa)',
        border: '1px solid transparent',
        borderRadius: 'var(--tu-radius-sm, 4px)',
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        cursor: 'pointer',
        fontFamily: 'inherit',
        fontSize: '14px',
        lineHeight: '20px',
        margin: '0',
        minHeight: '36px',
        padding: '6px 8px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-button-border', {
      selector: '.tu-date-picker__button::after',
      properties: { border: 'none' },
    });
    this.styleManager.addStyle('tu-date-picker-trigger', {
      selector: '.tu-date-picker__trigger',
      properties: {
        alignItems: 'center',
        border: '1px solid var(--tu-border, #ebedf0)',
        borderRadius: 'var(--tu-radius-md, 8px)',
        display: 'flex',
        justifyContent: 'space-between',
        minHeight: '42px',
        padding: '8px 12px',
        textAlign: 'left',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-date-picker-chevron', {
      selector: '.tu-date-picker__chevron',
      properties: {
        borderBottom: '1.5px solid var(--tu-text-secondary, #969799)',
        borderRight: '1.5px solid var(--tu-text-secondary, #969799)',
        display: 'block',
        flexShrink: 0,
        height: '7px',
        margin: '0 2px 4px 10px',
        transform: 'rotate(45deg)',
        width: '7px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-disabled', {
      selector: '.tu-date-picker__button--disabled',
      properties: { cursor: 'not-allowed', opacity: 0.55 },
    });
    this.styleManager.addStyle('tu-date-picker-backdrop', {
      selector: '.tu-date-picker__backdrop',
      properties: {
        background: 'rgba(0, 0, 0, 0.45)',
        bottom: '0',
        left: '0',
        position: 'fixed',
        right: '0',
        top: '0',
        touchAction: 'none',
        zIndex: 'var(--tu-popup-z-index, 1000)',
      },
    });
    this.styleManager.addStyle('tu-date-picker-panel', {
      selector: '.tu-date-picker__panel',
      properties: {
        background: '#ffffff',
        border: '1px solid var(--tu-border, #ebedf0)',
        borderRadius: '16px 16px 0 0',
        bottom: '0',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        left: '0',
        maxHeight: '85vh',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        padding: '16px',
        paddingBottom: 'calc(16px + env(safe-area-inset-bottom))',
        position: 'fixed',
        right: '0',
        transform: 'translateY(100%)',
        transition: 'transform var(--tu-duration, 300ms) ease',
        visibility: 'hidden',
        zIndex: 'var(--tu-popup-z-index, 1000)',
      },
      media: {
        '(prefers-reduced-motion: reduce)': { transition: 'none' },
      },
    });
    this.styleManager.addStyle('tu-date-picker-panel-open', {
      selector: '.tu-date-picker__panel--open',
      properties: { transform: 'translateY(0)', visibility: 'visible' },
    });
    this.styleManager.addStyle('tu-date-picker-desktop-backdrop', {
      selector: '.tu-date-picker--web .tu-date-picker__backdrop',
      properties: {},
      media: {
        '(min-width: 768px)': { background: 'transparent' },
      },
    });
    this.styleManager.addStyle('tu-date-picker-dropdown', {
      selector: '.tu-date-picker--web .tu-date-picker__panel--open',
      properties: {},
      media: {
        '(min-width: 768px)': {
          borderRadius: 'var(--tu-radius-md, 8px)',
          bottom: 'auto',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.14)',
          maxWidth: '100%',
          paddingBottom: '16px',
          position: 'absolute',
          right: 'auto',
          top: 'calc(100% + 8px)',
          transform: 'none',
          transition: 'none',
          width: '360px',
        },
      },
    });
    this.styleManager.addStyle('tu-date-picker-title', {
      selector: '.tu-date-picker__title',
      properties: { flexShrink: 0, fontSize: '17px', fontWeight: '600' },
    });
    this.styleManager.addStyle('tu-date-picker-native-labels', {
      selector: '.tu-date-picker__native-labels',
      properties: {
        color: 'var(--tu-text-secondary, #646566)',
        display: 'flex',
        fontSize: '12px',
        fontWeight: '600',
        lineHeight: '24px',
        marginTop: '8px',
        textAlign: 'center',
      },
    });
    this.styleManager.addStyle('tu-date-picker-native-label', {
      selector: '.tu-date-picker__native-label',
      properties: { flex: 1 },
    });
    this.styleManager.addStyle('tu-date-picker-native-wheel', {
      selector: '.tu-date-picker__native-wheel',
      properties: { display: 'block', height: '200px', width: '100%' },
      media: {
        '(max-height: 480px)': { height: '120px' },
      },
    });
    this.styleManager.addStyle('tu-date-picker-native-option', {
      selector: '.tu-date-picker__native-option',
      properties: {
        fontSize: '16px',
        fontVariantNumeric: 'tabular-nums',
        height: '40px',
        lineHeight: '40px',
        textAlign: 'center',
      },
    });
    this.styleManager.addStyle('tu-date-picker-confirm', {
      selector: '.tu-date-picker__confirm',
      properties: {
        background: 'var(--tu-primary, #1677ff)',
        color: '#ffffff',
        fontWeight: '600',
      },
    });
    this.styleManager.addStyle('tu-date-picker-actions', {
      selector: '.tu-date-picker__actions',
      properties: {
        display: 'flex',
        flexShrink: 0,
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        marginTop: '12px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-action', {
      selector: '.tu-date-picker__action',
      properties: {
        borderRadius: 'var(--tu-radius-md, 8px)',
        marginLeft: '8px',
        minHeight: '40px',
        padding: '8px 14px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-status', {
      selector: '.tu-date-picker__status',
      properties: {
        color: 'var(--tu-text-secondary, #969799)',
        marginTop: '4px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-error', {
      selector: '.tu-date-picker__error',
      properties: { color: 'var(--tu-danger, #ff3141)', marginTop: '6px' },
    });
  }

  protected beforeMount(): void {
    this.state.useWebLayout = typeof document !== 'undefined';
  }

  protected render(): VNode {
    const range = this.props.range === 'range';
    const disabled =
      this.props.disabled === true || this.props.disabled === 'true';
    const choosingEnd = this.state.step === 2;
    const open = this.state.step !== 0;
    const trigger = range
      ? this.props.start && this.props.end
        ? `${this.props.start} 至 ${this.props.end}`
        : this.props.placeholder || '开始时间 至 结束时间'
      : this.props.start || this.props.placeholder || '请选择时间';
    const title = range
      ? choosingEnd
        ? '选择结束时间'
        : '选择开始时间'
      : '选择时间';
    const rootClass = `tu-date-picker${this.state.useWebLayout ? ' tu-date-picker--web' : ''}`;
    return h('div', { className: rootClass }, [
      h(
        'button',
        {
          type: 'button',
          className: `tu-date-picker__button tu-date-picker__trigger${disabled ? ' tu-date-picker__button--disabled' : ''}`,
          disabled: disabled,
        },
        [
          h('span', {}, [`${trigger}`]),
          h('span', { className: 'tu-date-picker__chevron' }, []),
        ],
        { click: () => this.onOpen() }
      ),
      h(
        'div',
        { className: 'tu-date-picker__backdrop' },
        [],
        { click: () => this.onCancel() },
        undefined,
        { if: open }
      ),
      h(
        'div',
        {
          className: `tu-date-picker__panel${open ? ' tu-date-picker__panel--open' : ''}`,
          role: 'dialog',
          title: `${title}`,
        },
        [
          h('div', { className: 'tu-date-picker__title' }, [`${title}`]),
          h(
            'div',
            { className: 'tu-date-picker__status' },
            [`开始时间：${this.state.draftStart}`],
            undefined,
            undefined,
            { show: choosingEnd }
          ),
          h(
            'div',
            {},
            [
              createComponent({
                component: DatePickerWheels,
                key: this.state.step,
                props: { columns: this.state.columns },
                emitters: { change: (value) => this.onWebChange(value) },
              }),
            ],
            undefined,
            undefined,
            { if: open && this.state.useWebLayout }
          ),
          h(
            'div',
            {},
            [
              h(
                'div',
                { className: 'tu-date-picker__native-labels' },
                each(
                  this.state.columns,
                  (column) =>
                    h('span', { className: 'tu-date-picker__native-label' }, [
                      `${column.label}`,
                    ]),
                  (column) => column.part
                )
              ),
              h(
                'picker-view',
                {
                  className: 'tu-date-picker__native-wheel',
                  // 小程序的单表达式绑定保留原生数组类型。
                  value: `${this.state.indices}`,
                  indicatorStyle:
                    'box-sizing: border-box; height: 40px; border-top: 1px solid #e5efff; border-bottom: 1px solid #e5efff; background: rgba(22, 119, 255, 0.06);',
                  immediateChange: true,
                },
                each(
                  this.state.columns,
                  (column) =>
                    h(
                      'picker-view-column',
                      {},
                      each(
                        column.options,
                        (option) =>
                          h(
                            'div',
                            { className: 'tu-date-picker__native-option' },
                            [`${option.label}`]
                          ),
                        (option) => option.value
                      )
                    ),
                  (column) => column.part
                ),
                { change: (event) => this.onNativeChange(event) }
              ),
            ],
            undefined,
            undefined,
            { if: open && !this.state.useWebLayout }
          ),
          h(
            'div',
            { className: 'tu-date-picker__error', role: 'status' },
            [`${this.state.error}`],
            undefined,
            undefined,
            { show: !!this.state.error }
          ),
          h('div', { className: 'tu-date-picker__actions' }, [
            h(
              'button',
              {
                type: 'button',
                className:
                  'tu-date-picker__button tu-date-picker__action tu-date-picker__back',
              },
              ['上一步'],
              { click: () => this.onBack() },
              undefined,
              { show: choosingEnd }
            ),
            h(
              'button',
              {
                type: 'button',
                className:
                  'tu-date-picker__button tu-date-picker__action tu-date-picker__cancel',
              },
              ['取消'],
              { click: () => this.onCancel() }
            ),
            h(
              'button',
              {
                type: 'button',
                className:
                  'tu-date-picker__button tu-date-picker__action tu-date-picker__confirm',
              },
              [`${range && !choosingEnd ? '下一步' : '确定'}`],
              { click: () => this.onConfirm() }
            ),
          ]),
        ]
      ),
    ]);
  }

  protected onPropsChange(): void {
    if (
      this.state.step &&
      (this.isDisabled() ||
        (this.props.mode || 'date') !== this.state.draftMode)
    ) {
      this.setState({ step: 0 });
    }
  }

  private isDisabled(): boolean {
    return this.props.disabled === true || this.props.disabled === 'true';
  }

  private onOpen(): void {
    if (this.isDisabled() || this.state.step !== 0) return;
    this.openDraft(this.props.start, this.props.mode || 'date', 1, '');
  }

  private onBack(): void {
    if (this.state.step !== 2) return;
    this.openDraft(this.state.draftStart, this.state.draftMode, 1, '');
  }

  private onCancel(): void {
    if (this.state.step === 0) return;
    this.closeDraft();
    this.emit('cancel');
  }

  private onConfirm(): void {
    const { step, draftMode, draftStart, selection } = this.state;
    if (!step || this.isDisabled()) return;
    const latest = { ...selection };
    if (this.state.useWebLayout) {
      for (const [part, value] of readDatePickerWheels(this.el)) {
        latest[part] = value;
      }
    }
    const draftValue = formatDatePickerValue(
      clampDatePickerDay(latest),
      draftMode
    );
    if (this.props.range === 'range' && step === 1) {
      const end = parseDatePickerValue(this.props.end, draftMode);
      const next =
        end && this.props.end && this.props.end >= draftValue
          ? this.props.end
          : draftValue;
      this.openDraft(next, draftMode, 2, draftValue);
      return;
    }
    if (step === 2 && draftValue < draftStart) {
      this.setState({ error: '结束时间不能早于开始时间' });
      return;
    }
    this.closeDraft();
    if (step === 2) this.emit('change', [draftStart, draftValue]);
    else this.emit('change', draftValue);
  }

  private closeDraft(): void {
    this.setState({ step: 0 });
    if (!this.state.useWebLayout) return;
    const root = this.el;
    if (root instanceof HTMLElement) {
      root
        .querySelector<HTMLButtonElement>('.tu-date-picker__trigger')
        ?.focus({ preventScroll: true });
    }
  }

  private onWebChange(value: unknown): void {
    if (!this.state.step || !Array.isArray(value)) return;
    const column = this.state.columns.find(({ part }) => part === value[0]);
    const option = column?.options.find(
      ({ value: optionValue }) => optionValue === value[1]
    );
    if (
      !column ||
      !option ||
      this.state.selection[column.part] === option.value
    )
      return;
    const { selection, draftMode } = this.state;
    this.setState(
      datePickerDraft(
        draftMode,
        setDatePickerPart(selection, column.part, option.value)
      )
    );
  }

  private onNativeChange(event: unknown): void {
    const indices = (event as { detail?: { value?: unknown } })?.detail?.value;
    const { columns, draftMode, selection, step } = this.state;
    if (!step || !Array.isArray(indices) || indices.length !== columns.length)
      return;
    const next = { ...selection };
    for (const [index, column] of columns.entries()) {
      const optionIndex = indices[index];
      const option =
        Number.isInteger(optionIndex) && column.options[optionIndex];
      if (!option) return;
      next[column.part] = option.value;
    }
    if (columns.every(({ part }) => next[part] === selection[part])) return;
    this.setState(datePickerDraft(draftMode, clampDatePickerDay(next)));
  }

  private openDraft(
    value: string | undefined,
    mode: TuDatePickerMode,
    step: 1 | 2,
    draftStart: string
  ): void {
    const selection =
      parseDatePickerValue(value, mode) || currentDatePickerSelection();
    this.setState({
      ...datePickerDraft(mode, selection),
      step,
      draftMode: mode,
      draftStart,
    });
  }
}

export class TuDatePicker extends Component<TuDatePickerProps, object> {
  protected initState(): object {
    return {};
  }

  protected initStyles(): void {}

  protected render(): VNode {
    return createComponent({
      component: DatePickerControl,
      props: {
        mode: this.props.mode,
        start: this.props.value,
        disabled: this.props.disabled,
        placeholder: this.props.placeholder,
      },
      emitters: {
        change: (value) => this.onChange(value),
        cancel: () => this.onCancel(),
      },
    });
  }

  private onChange(value: unknown): void {
    this.emit('change', value);
  }

  private onCancel(): void {
    this.emit('cancel');
  }
}

export class TuDateRangePicker extends Component<
  TuDateRangePickerProps,
  object
> {
  protected initState(): object {
    return {};
  }

  protected initStyles(): void {}

  protected render(): VNode {
    return createComponent({
      component: DatePickerControl,
      props: {
        mode: this.props.mode,
        start: this.props.value ? this.props.value[0] : '',
        end: this.props.value ? this.props.value[1] : '',
        disabled: this.props.disabled,
        placeholder: this.props.placeholder,
        range: 'range',
      },
      emitters: {
        change: (value) => this.onChange(value),
        cancel: () => this.onCancel(),
      },
    });
  }

  private onChange(value: unknown): void {
    this.emit('change', value);
  }

  private onCancel(): void {
    this.emit('cancel');
  }
}
