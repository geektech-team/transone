import { Component, h, type VNode } from 'transone';
import { numberProp, isTrueProp } from './component-props';

export interface TuStepperProps {
  /** 当前值，由父级维护。未传时取 min。 */
  value?: number;
  /** 最小值，默认 0。 */
  min?: number;
  /** 最大值。 */
  max?: number;
  /** 单次增减的步长，默认 1。 */
  step?: number;
  /** 禁用增减操作。 */
  disabled?: boolean;
}

interface StepperState {
  displayedValue: number;
  decreaseTo: number | null;
  increaseTo: number | null;
}

function decimalPlaces(value: number): number {
  const [coefficient, exponent = '0'] = String(value).split('e');
  const dot = coefficient.indexOf('.');
  const fractionLength = dot === -1 ? 0 : coefficient.length - dot - 1;
  return Math.max(0, fractionLength - Number(exponent));
}

/** 超过最小或最大值时收敛到边界，相同值不触发 change。 */
function stepTowards(
  value: number,
  delta: number,
  limit: number,
  precision: number
): number | null {
  const sum = value + delta;
  const rounded =
    precision <= 100 && Number.isFinite(sum)
      ? Number(sum.toFixed(precision))
      : sum;
  const next = delta < 0 ? Math.max(limit, rounded) : Math.min(limit, rounded);
  return Number.isFinite(next) && next !== value ? next : null;
}

/** 使用加减按钮调整数值，并通过 change 回传建议的新值。 */
export class TuStepper extends Component<TuStepperProps, StepperState> {
  protected initState(): StepperState {
    return {
      displayedValue: this.props.value ?? this.props.min ?? 0,
      decreaseTo: null,
      increaseTo: 1,
    };
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-stepper', {
      selector: '.tu-stepper',
      properties: {
        alignItems: 'stretch',
        display: 'inline-flex',
        maxWidth: '100%',
      },
    });
    this.styleManager.addStyle('tu-stepper-button', {
      selector: '.tu-stepper__button',
      properties: {
        alignItems: 'center',
        background: 'var(--tu-background, #f7f8fa)',
        border: '1px solid var(--tu-border, #ebedf0)',
        borderRadius: 'var(--tu-radius-sm, 4px)',
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        cursor: 'pointer',
        display: 'flex',
        flexShrink: 0,
        fontSize: '18px',
        justifyContent: 'center',
        lineHeight: 1,
        margin: '0',
        minHeight: '36px',
        padding: '0',
        width: '36px',
      },
    });
    this.styleManager.addStyle('tu-stepper-button-border', {
      selector: '.tu-stepper__button::after',
      properties: { border: 'none' },
    });
    this.styleManager.addStyle('tu-stepper-button-disabled', {
      selector: '.tu-stepper__button--disabled',
      properties: {
        cursor: 'not-allowed',
        opacity: 0.5,
      },
    });
    this.styleManager.addStyle('tu-stepper-value', {
      selector: '.tu-stepper__value',
      properties: {
        alignItems: 'center',
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        display: 'flex',
        fontSize: '14px',
        justifyContent: 'center',
        minWidth: '42px',
        padding: '0 6px',
      },
    });
  }

  protected beforeMount(): void {
    this.updateOptions();
  }

  protected onPropsChange(): void {
    this.updateOptions();
  }

  protected render(): VNode {
    const decreaseDisabled = this.state.decreaseTo === null;
    const increaseDisabled = this.state.increaseTo === null;
    return h('div', { className: 'tu-stepper' }, [
      h(
        'button',
        {
          type: 'button',
          title: '减少',
          className: `tu-stepper__button tu-stepper__minus${decreaseDisabled ? ' tu-stepper__button--disabled' : ''}`,
          disabled: decreaseDisabled,
        },
        ['−'],
        { click: () => this.onDecrease() }
      ),
      h('span', { className: 'tu-stepper__value', role: 'status' }, [
        `${this.state.displayedValue}`,
      ]),
      h(
        'button',
        {
          type: 'button',
          title: '增加',
          className: `tu-stepper__button tu-stepper__plus${increaseDisabled ? ' tu-stepper__button--disabled' : ''}`,
          disabled: increaseDisabled,
        },
        ['+'],
        { click: () => this.onIncrease() }
      ),
    ]);
  }

  private updateOptions(): void {
    const min = numberProp(this.props.min, 0);
    const max = Math.max(min, numberProp(this.props.max, Infinity));
    const value = Math.max(
      min,
      Math.min(max, numberProp(this.props.value, min))
    );
    const rawStep = numberProp(this.props.step, 1);
    const step = rawStep > 0 ? rawStep : 1;
    const disabled = isTrueProp(this.props.disabled);
    const precision = Math.max(decimalPlaces(value), decimalPlaces(step));
    this.setState({
      displayedValue: value,
      decreaseTo: disabled ? null : stepTowards(value, -step, min, precision),
      increaseTo: disabled ? null : stepTowards(value, step, max, precision),
    });
  }

  private onDecrease(): void {
    const next = this.state.decreaseTo;
    if (next !== null) this.emit('change', next);
  }

  private onIncrease(): void {
    const next = this.state.increaseTo;
    if (next !== null) this.emit('change', next);
  }
}
