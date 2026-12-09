import { Component, h, type VNode } from 'transone';
import { numberProp, isTrueProp } from './component-props';

export interface TuTextareaProps {
  /** 由父级维护的文本内容。 */
  value?: string;
  /** 空值时显示的提示。 */
  placeholder?: string;
  /** 最大输入长度。未传时不限。 */
  maxlength?: number;
  /** 显示字数，默认 false。 */
  showCount?: boolean;
  /** 可见行数，默认 3。 */
  rows?: number;
  /** 容器宽度，不传时铺满父容器。 */
  width?: `${number}px`;
  /** 禁用。 */
  disabled?: boolean;
  /** 只读。 */
  readonly?: boolean;
}

interface TextareaState {
  textareaHeight: number;
  charCount: number;
  charLimit: number;
  useNativeFallback: boolean;
}

function textInputValue(event: unknown): string | undefined {
  if (!event || typeof event !== 'object') return undefined;
  if (
    'detail' in event &&
    event.detail &&
    typeof event.detail === 'object' &&
    'value' in event.detail &&
    typeof event.detail.value === 'string'
  ) {
    return event.detail.value;
  }
  if (
    'target' in event &&
    event.target &&
    typeof event.target === 'object' &&
    'value' in event.target &&
    typeof event.target.value === 'string'
  ) {
    return event.target.value;
  }
}

/** 多行输入。父级通过 input 接收新值，同时可订阅 focus 和 blur。 */
export class TuTextarea extends Component<TuTextareaProps, TextareaState> {
  protected initState(): TextareaState {
    const initialValue = this.props.value ?? '';
    return {
      textareaHeight: 86,
      charCount: initialValue.length,
      charLimit: this.props.maxlength ?? -1,
      useNativeFallback: false,
    };
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-textarea', {
      selector: '.tu-textarea',
      properties: {
        background: 'var(--tu-background, #f7f8fa)',
        border: '1px solid var(--tu-border, #ebedf0)',
        borderRadius: 'var(--tu-radius-md, 8px)',
        boxSizing: 'border-box',
        display: 'block',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-textarea-disabled', {
      selector: '.tu-textarea--disabled',
      properties: { opacity: 0.6 },
    });
    this.styleManager.addStyle('tu-textarea-control', {
      selector: '.tu-textarea__control',
      properties: {
        background: 'transparent',
        border: 'none',
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        display: 'block',
        fontFamily: 'inherit',
        fontSize: '16px',
        lineHeight: '22px',
        padding: '10px 12px',
        resize: 'none',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-textarea-count', {
      selector: '.tu-textarea__count',
      properties: {
        color: 'var(--tu-text-secondary, #969799)',
        fontSize: '12px',
        lineHeight: '16px',
        padding: '0 12px 8px',
        textAlign: 'right',
      },
    });
  }

  protected beforeMount(): void {
    // 小程序的 textarea 没有通用 readonly 属性，使用 disabled 阻止编辑。
    this.state.useNativeFallback = typeof document === 'undefined';
    this.updateConstraints();
  }

  protected onPropsChange(): void {
    this.updateConstraints();
  }

  protected render(): VNode {
    const value = this.props.value || '';
    const readonlyProp: unknown = this.props.readonly;
    const disabledProp: unknown = this.props.disabled;
    const showCountProp: unknown = this.props.showCount;
    const readonly = readonlyProp === true || readonlyProp === 'true';
    const disabled = disabledProp === true || disabledProp === 'true';
    const showCount = showCountProp === true || showCountProp === 'true';
    const limit = this.state.charLimit;
    return h(
      'div',
      {
        className: `tu-textarea${disabled ? ' tu-textarea--disabled' : ''}`,
        style: {
          width: this.props.width || '',
          flexShrink: this.props.width ? '0' : '',
        },
      },
      [
        h(
          'textarea',
          {
            className: 'tu-textarea__control',
            value: value,
            placeholder: this.props.placeholder || '',
            showCount: false,
            controlled: true,
            disableDefaultPadding: true,
            readonly: readonly,
            disabled: disabled || (this.state.useNativeFallback && readonly),
            maxlength:
              limit >= 0 || this.state.useNativeFallback ? limit : null,
            style: { height: `${this.state.textareaHeight}px` },
          },
          [],
          {
            input: (event) => this.onInput(event),
            focus: () => this.onFocus(),
            blur: () => this.onBlur(),
          }
        ),
        h(
          'div',
          { className: 'tu-textarea__count' },
          [`${this.state.charCount}${limit >= 0 ? ' / ' + limit : ''}`],
          undefined,
          undefined,
          { if: showCount }
        ),
      ]
    );
  }

  private updateConstraints(): void {
    const rows = numberProp(this.props.rows, 3);
    const limit = numberProp(this.props.maxlength, -1);
    const value = this.props.value;
    this.setState({
      textareaHeight:
        22 * (Number.isSafeInteger(rows) && rows > 0 ? rows : 3) + 20,
      charCount: typeof value === 'string' ? value.length : 0,
      charLimit: Number.isSafeInteger(limit) && limit >= 0 ? limit : -1,
    });
  }

  private onInput(event: unknown): void {
    if (isTrueProp(this.props.disabled) || isTrueProp(this.props.readonly))
      return;
    const value = textInputValue(event);
    if (value === undefined) return;
    const limit = this.state.charLimit;
    // 保留原生 maxlength 的 UTF-16 计数规则，避免在表情中间截断。
    const next =
      limit >= 0 && value.length > limit
        ? value.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '')
        : value;
    this.emit('input', next);
  }

  private onFocus(): void {
    if (!isTrueProp(this.props.disabled)) this.emit('focus');
  }

  private onBlur(): void {
    if (!isTrueProp(this.props.disabled)) this.emit('blur');
  }
}
