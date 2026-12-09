import { Component, each, h, type VNode } from 'transone';
import type {
  DatePickerPart,
  DatePickerWheelColumn,
} from './date-picker-values';

interface DatePickerWheelsProps {
  columns?: DatePickerWheelColumn[];
}

const WHEEL_ROW_HEIGHT = 40;
const WHEEL_COLUMN = '.tu-date-picker__wheel-column';
const WHEEL_OPTION = '.tu-date-picker__wheel-option';

function wheelIndex(wheel: HTMLElement): number {
  return Math.max(0, Math.round(wheel.scrollTop / WHEEL_ROW_HEIGHT));
}

function isDatePickerPart(part: string | undefined): part is DatePickerPart {
  return (
    part === 'year' ||
    part === 'month' ||
    part === 'day' ||
    part === 'hour' ||
    part === 'minute'
  );
}

/** Read settled or in-flight scroll positions before confirming the draft. */
export function readDatePickerWheels(
  root: Node | null
): Array<[DatePickerPart, number]> {
  if (typeof HTMLElement === 'undefined' || !(root instanceof HTMLElement)) {
    return [];
  }
  const selection: Array<[DatePickerPart, number]> = [];
  for (const wheel of root.querySelectorAll<HTMLElement>(WHEEL_COLUMN)) {
    const part = wheel.dataset.part;
    const options = wheel.querySelectorAll<HTMLElement>(WHEEL_OPTION);
    const option = options[Math.min(wheelIndex(wheel), options.length - 1)];
    const value = Number(option?.dataset.value);
    if (
      wheel.dataset.syncedIndex !== undefined &&
      isDatePickerPart(part) &&
      Number.isInteger(value)
    ) {
      selection.push([part, value]);
    }
  }
  return selection;
}

export class DatePickerWheels extends Component<DatePickerWheelsProps, object> {
  private keyboardAbort: AbortController | null = null;

  protected initState(): object {
    return {};
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-date-picker-wheel-layout', {
      selector: '.tu-date-picker__wheel-labels, .tu-date-picker__wheel-grid',
      properties: { display: 'flex', width: '100%' },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-label', {
      selector: '.tu-date-picker__wheel-label',
      properties: {
        color: 'var(--tu-text-secondary, #969799)',
        flex: '1 1 0%',
        fontSize: '12px',
        lineHeight: '18px',
        minWidth: '0',
        paddingBottom: '4px',
        textAlign: 'center',
      },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-grid', {
      selector: '.tu-date-picker__wheel-grid',
      properties: { isolation: 'isolate', position: 'relative' },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-band', {
      selector: '.tu-date-picker__wheel-grid::before',
      properties: {
        background: 'rgba(22, 119, 255, 0.06)',
        borderBottom: '1px solid rgba(22, 119, 255, 0.14)',
        borderRadius: 'var(--tu-radius-md, 8px)',
        borderTop: '1px solid rgba(22, 119, 255, 0.14)',
        boxSizing: 'border-box',
        content: '""',
        height: `${WHEEL_ROW_HEIGHT}px`,
        left: '0',
        pointerEvents: 'none',
        position: 'absolute',
        right: '0',
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: '-1',
      },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-column', {
      selector: '.tu-date-picker__wheel-column',
      properties: {
        borderRadius: 'var(--tu-radius-md, 8px)',
        boxSizing: 'border-box',
        flex: '1 1 0%',
        height: `${WHEEL_ROW_HEIGHT * 5}px`,
        minWidth: '0',
        overflowX: 'hidden',
        overflowY: 'auto',
        overscrollBehaviorY: 'contain',
        padding: `${WHEEL_ROW_HEIGHT * 2}px 0`,
        scrollbarWidth: 'none',
        scrollSnapType: 'y mandatory',
        touchAction: 'pan-y',
      },
      media: {
        '(max-height: 480px)': {
          height: `${WHEEL_ROW_HEIGHT * 3}px`,
          padding: `${WHEEL_ROW_HEIGHT}px 0`,
        },
      },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-scrollbar', {
      selector: '.tu-date-picker__wheel-column::-webkit-scrollbar',
      properties: { display: 'none' },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-focus', {
      selector: '.tu-date-picker__wheel-column:focus-visible',
      properties: {
        outline: '2px solid var(--tu-primary, #1677ff)',
        outlineOffset: '-2px',
      },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-option', {
      selector: '.tu-date-picker__wheel-option',
      properties: {
        color: 'var(--tu-text-secondary, #74767b)',
        cursor: 'pointer',
        fontSize: '17px',
        fontVariantNumeric: 'tabular-nums',
        height: `${WHEEL_ROW_HEIGHT}px`,
        lineHeight: `${WHEEL_ROW_HEIGHT}px`,
        scrollSnapAlign: 'center',
        textAlign: 'center',
        userSelect: 'none',
        whiteSpace: 'nowrap',
      },
    });
    this.styleManager.addStyle('tu-date-picker-wheel-selected', {
      selector: '.tu-date-picker__wheel-option--selected',
      properties: { color: 'var(--tu-text, #323233)', fontWeight: 600 },
    });
  }

  protected render(): VNode {
    return h('div', { className: 'tu-date-picker__wheels' }, [
      h(
        'div',
        { className: 'tu-date-picker__wheel-labels' },
        each(
          this.props.columns || [],
          (column) =>
            h('div', { className: 'tu-date-picker__wheel-label' }, [
              `${column.label}`,
            ]),
          (column) => column.part
        )
      ),
      h(
        'div',
        { className: 'tu-date-picker__wheel-grid' },
        each(
          this.props.columns || [],
          (column) =>
            h(
              'div',
              {
                className: 'tu-date-picker__wheel-column',
                dataPart: column.part,
                role: 'spinbutton',
                tabIndex: 0,
              },
              each(
                column.options,
                (option, index) =>
                  h(
                    'div',
                    {
                      className: `tu-date-picker__wheel-option${index === column.index ? ' tu-date-picker__wheel-option--selected' : ''}`,
                      dataIndex: index,
                      dataValue: option.value,
                    },
                    [`${option.label}`]
                  ),
                (option) => option.value
              ),
              {
                scroll: (event) => this.onScroll(event),
                click: (event) => this.onWheelClick(event),
              }
            ),
          (column) => column.part
        )
      ),
    ]);
  }

  protected onMounted(): void {
    const root = this.el;
    if (typeof HTMLElement === 'undefined' || !(root instanceof HTMLElement)) {
      return;
    }
    this.keyboardAbort = new AbortController();
    root.addEventListener(
      'keydown',
      this.guardCallback((event: KeyboardEvent) => this.onWheelKey(event)),
      { signal: this.keyboardAbort.signal }
    );
    // Child mount hooks run before the new wheel is inserted in its panel.
    queueMicrotask(this.guardCallback(() => this.syncColumns()));
  }

  protected onUpdated(): void {
    this.syncColumns();
  }

  protected onUnmounted(): void {
    this.keyboardAbort?.abort();
    this.keyboardAbort = null;
  }

  private syncColumns(): void {
    const root = this.el;
    if (typeof HTMLElement === 'undefined' || !(root instanceof HTMLElement)) {
      return;
    }
    for (const wheel of root.querySelectorAll<HTMLElement>(WHEEL_COLUMN)) {
      const column = this.columnFor(wheel);
      const selected = column?.options[column.index];
      if (!column || !selected) continue;
      const index = String(column.index);
      if (wheel.dataset.syncedIndex !== index) {
        wheel.dataset.syncedIndex = index;
        // Live scroll changes already put the nearest row in the right place.
        // Keep the fractional offset so momentum can finish naturally.
        if (wheelIndex(wheel) !== column.index) {
          wheel.scrollTop = column.index * WHEEL_ROW_HEIGHT;
        }
      }
      wheel.setAttribute('aria-label', column.label);
      wheel.setAttribute('aria-valuemin', String(column.options[0].value));
      wheel.setAttribute(
        'aria-valuemax',
        String(column.options[column.options.length - 1].value)
      );
      wheel.setAttribute('aria-valuenow', String(selected.value));
      wheel.setAttribute('aria-valuetext', selected.label);
    }
  }

  private columnFor(wheel: HTMLElement): DatePickerWheelColumn | undefined {
    return this.props.columns?.find(
      (column) => column.part === wheel.dataset.part
    );
  }

  private onScroll(event: Event): void {
    const wheel = event.currentTarget;
    if (typeof HTMLElement !== 'undefined' && wheel instanceof HTMLElement) {
      this.selectWheelIndex(wheel, wheelIndex(wheel), false);
    }
  }

  private onWheelClick(event: Event): void {
    const wheel = event.currentTarget;
    const target = event.target;
    if (
      typeof HTMLElement === 'undefined' ||
      !(wheel instanceof HTMLElement) ||
      !(target instanceof Element)
    )
      return;
    const option = target.closest<HTMLElement>(WHEEL_OPTION);
    if (option)
      this.selectWheelIndex(wheel, Number(option.dataset.index), true);
  }

  private onWheelKey(event: KeyboardEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const wheel = target.closest<HTMLElement>(WHEEL_COLUMN);
    if (!wheel) return;
    const column = this.columnFor(wheel);
    if (!column) return;
    let index =
      wheel.dataset.syncedIndex === undefined
        ? column.index
        : wheelIndex(wheel);
    switch (event.key) {
      case 'ArrowUp':
        index++;
        break;
      case 'ArrowDown':
        index--;
        break;
      case 'Home':
        index = 0;
        break;
      case 'End':
        index = column.options.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.selectWheelIndex(wheel, index, true);
  }

  private selectWheelIndex(
    wheel: HTMLElement,
    requested: number,
    move: boolean
  ): void {
    const column = this.columnFor(wheel);
    if (!column) return;
    const index = Math.min(Math.max(0, requested), column.options.length - 1);
    const option = column.options[index];
    if (!option) return;
    if (move) wheel.scrollTop = index * WHEEL_ROW_HEIGHT;
    if (index !== column.index)
      this.emit('change', [column.part, option.value]);
  }
}
