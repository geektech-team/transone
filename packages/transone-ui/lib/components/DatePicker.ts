import { Component, createComponent, each, h, type VNode } from 'transone';
import {
  DATE_PICKER_MAX_YEAR,
  DATE_PICKER_MIN_YEAR,
  currentDatePickerSelection,
  datePickerOptions,
  datePickerPartLabel,
  datePickerParts,
  formatDatePickerValue,
  parseDatePickerValue,
  setDatePickerPart,
  type DatePickerPart,
  type DatePickerSelection,
  type TuDatePickerMode,
} from './date-picker-values';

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
  draftMode: TuDatePickerMode;
  selection: DatePickerSelection;
  activePart: DatePickerPart;
  yearPage: number;
  draftStart: string;
  draftValue: string;
  fields: Array<{ part: DatePickerPart; label: string }>;
  options: Array<{ value: number; label: string; selected: boolean }>;
  error: string;
}

function optionIndex(event: unknown): number {
  const dataset = (
    event as { currentTarget?: { dataset?: { index?: unknown } } }
  ).currentTarget?.dataset;
  return Number(dataset?.index ?? -1);
}

class DatePickerControl extends Component<
  DatePickerControlProps,
  DatePickerState
> {
  protected initState(): DatePickerState {
    return {
      step: 0,
      draftMode: 'date',
      selection: { year: 2000, month: 1, day: 1, hour: 0, minute: 0 },
      activePart: 'year',
      yearPage: 2000,
      draftStart: '',
      draftValue: '',
      fields: [],
      options: [],
      error: '',
    };
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-date-picker', {
      selector: '.tu-date-picker',
      properties: {
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        fontSize: '14px',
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
        border: '1px solid var(--tu-border, #ebedf0)',
        borderRadius: 'var(--tu-radius-md, 8px)',
        minHeight: '40px',
        padding: '8px 12px',
        textAlign: 'left',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-date-picker-disabled', {
      selector: '.tu-date-picker__button--disabled',
      properties: { cursor: 'not-allowed', opacity: 0.55 },
    });
    this.styleManager.addStyle('tu-date-picker-panel', {
      selector: '.tu-date-picker__panel',
      properties: {
        background: '#ffffff',
        border: '1px solid var(--tu-border, #ebedf0)',
        borderRadius: 'var(--tu-radius-md, 8px)',
        marginTop: '8px',
        padding: '12px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-title', {
      selector: '.tu-date-picker__title',
      properties: { fontSize: '15px', fontWeight: '600', marginBottom: '8px' },
    });
    this.styleManager.addStyle('tu-date-picker-list', {
      selector: '.tu-date-picker__fields, .tu-date-picker__options',
      properties: { display: 'flex', flexWrap: 'wrap', margin: '-2px' },
    });
    this.styleManager.addStyle('tu-date-picker-field', {
      selector: '.tu-date-picker__field',
      properties: { margin: '2px' },
    });
    this.styleManager.addStyle('tu-date-picker-option', {
      selector: '.tu-date-picker__option',
      properties: {
        margin: '2px',
        padding: '6px 2px',
        textAlign: 'center',
        width: 'calc(16.666% - 4px)',
      },
    });
    this.styleManager.addStyle('tu-date-picker-pager', {
      selector: '.tu-date-picker__years',
      properties: {
        alignItems: 'center',
        display: 'flex',
        justifyContent: 'space-between',
        margin: '8px 0',
      },
    });
    this.styleManager.addStyle('tu-date-picker-selected', {
      selector: '.tu-date-picker__button--selected, .tu-date-picker__confirm',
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
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        marginTop: '10px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-action', {
      selector: '.tu-date-picker__action',
      properties: { marginLeft: '6px' },
    });
    this.styleManager.addStyle('tu-date-picker-status', {
      selector: '.tu-date-picker__status',
      properties: {
        color: 'var(--tu-text-secondary, #969799)',
        marginTop: '8px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-error', {
      selector: '.tu-date-picker__error',
      properties: { color: 'var(--tu-danger, #ff3141)', marginTop: '6px' },
    });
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
    const prevDisabled = this.state.yearPage <= DATE_PICKER_MIN_YEAR;
    const nextDisabled = this.state.yearPage >= DATE_PICKER_MAX_YEAR;
    return h('div', { className: 'tu-date-picker' }, [
      h(
        'button',
        {
          type: 'button',
          className: `tu-date-picker__button tu-date-picker__trigger${disabled ? ' tu-date-picker__button--disabled' : ''}`,
          disabled: disabled,
        },
        [`${trigger}`],
        { click: () => this.onOpen() }
      ),
      h(
        'div',
        { className: 'tu-date-picker__panel' },
        [
          h('div', { className: 'tu-date-picker__title' }, [`${title}`]),
          h(
            'div',
            { className: 'tu-date-picker__fields' },
            each(
              this.state.fields,
              (field, index) =>
                h(
                  'button',
                  {
                    type: 'button',
                    className: `tu-date-picker__button tu-date-picker__field${field.part === this.state.activePart ? ' tu-date-picker__button--selected' : ''}`,
                    dataIndex: index,
                  },
                  [`${field.label}`],
                  { click: (event) => this.onField(event) }
                ),
              (field) => field.part
            )
          ),
          h(
            'div',
            { className: 'tu-date-picker__years' },
            [
              h(
                'button',
                {
                  type: 'button',
                  className: `tu-date-picker__button tu-date-picker__year-prev${prevDisabled ? ' tu-date-picker__button--disabled' : ''}`,
                  disabled: prevDisabled,
                },
                ['上一组年份'],
                { click: () => this.onYearPrev() }
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: `tu-date-picker__button tu-date-picker__year-next${nextDisabled ? ' tu-date-picker__button--disabled' : ''}`,
                  disabled: nextDisabled,
                },
                ['下一组年份'],
                { click: () => this.onYearNext() }
              ),
            ],
            undefined,
            undefined,
            { show: this.state.activePart === 'year' }
          ),
          h(
            'div',
            { className: 'tu-date-picker__options' },
            each(
              this.state.options,
              (option, index) =>
                h(
                  'button',
                  {
                    type: 'button',
                    className: `tu-date-picker__button tu-date-picker__option${option.selected ? ' tu-date-picker__button--selected' : ''}`,
                    dataIndex: index,
                  },
                  [`${option.label}`],
                  { click: (event) => this.onOption(event) }
                ),
              (option) => option.value
            )
          ),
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
        ],
        undefined,
        undefined,
        { if: open }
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
    this.setState({ step: 0 });
    this.emit('cancel');
  }

  private onConfirm(): void {
    const { step, draftMode, draftStart, draftValue } = this.state;
    if (!step || this.isDisabled()) return;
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
    this.setState({ step: 0 });
    if (step === 2) this.emit('change', [draftStart, draftValue]);
    else this.emit('change', draftValue);
  }

  private onField(event: unknown): void {
    if (!this.state.step) return;
    const field = this.state.fields[optionIndex(event)];
    if (!field) return;
    const { selection, draftMode } = this.state;
    this.updateDraft(
      selection,
      field.part,
      Math.floor(selection.year / 10) * 10,
      draftMode
    );
  }

  private onOption(event: unknown): void {
    if (!this.state.step) return;
    const option = this.state.options[optionIndex(event)];
    if (!option) return;
    const { selection, activePart, draftMode } = this.state;
    const nextSelection = setDatePickerPart(
      selection,
      activePart,
      option.value
    );
    const parts = datePickerParts(draftMode);
    const nextPart = parts[parts.indexOf(activePart) + 1] || activePart;
    this.updateDraft(
      nextSelection,
      nextPart,
      Math.floor(nextSelection.year / 10) * 10,
      draftMode
    );
  }

  private onYearPrev(): void {
    this.moveYears(-10);
  }

  private onYearNext(): void {
    this.moveYears(10);
  }

  private moveYears(offset: number): void {
    if (!this.state.step || this.state.activePart !== 'year') return;
    const page = this.state.yearPage + offset;
    if (page < DATE_PICKER_MIN_YEAR || page > DATE_PICKER_MAX_YEAR) return;
    this.updateDraft(this.state.selection, 'year', page, this.state.draftMode);
  }

  private openDraft(
    value: string | undefined,
    mode: TuDatePickerMode,
    step: 1 | 2,
    draftStart: string
  ): void {
    const selection =
      parseDatePickerValue(value, mode) || currentDatePickerSelection();
    this.updateDraft(
      selection,
      datePickerParts(mode)[0],
      Math.floor(selection.year / 10) * 10,
      mode
    );
    this.setState({ step, draftMode: mode, draftStart });
  }

  private updateDraft(
    selection: DatePickerSelection,
    activePart: DatePickerPart,
    yearPage: number,
    mode: TuDatePickerMode
  ): void {
    this.setState({
      selection,
      activePart,
      yearPage,
      draftValue: formatDatePickerValue(selection, mode),
      fields: datePickerParts(mode).map((part) => ({
        part,
        label: datePickerPartLabel(part, selection),
      })),
      options: datePickerOptions(activePart, selection, yearPage).map(
        (option) => ({
          value: option.value,
          label: option.label,
          selected: option.value === selection[activePart],
        })
      ),
      error: '',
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
