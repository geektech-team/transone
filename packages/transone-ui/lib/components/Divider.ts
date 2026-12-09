import { Component, h, type VNode } from 'transone';

export interface TuDividerProps {
  /** 分割线中央的文案。 */
  label?: string;
}

export class TuDivider extends Component<TuDividerProps, object> {
  protected initState(): object {
    return {};
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-divider', {
      selector: '.tu-divider',
      properties: {
        alignItems: 'center',
        boxSizing: 'border-box',
        display: 'flex',
        flexShrink: '0',
        margin: '12px 0',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-divider-line', {
      selector: '.tu-divider__line',
      properties: {
        borderTop: '1px solid var(--tu-border, #ebedf0)',
        flex: '1',
        minWidth: '0',
      },
    });
    this.styleManager.addStyle('tu-divider-label', {
      selector: '.tu-divider__label',
      properties: {
        color: 'var(--tu-text-secondary, #969799)',
        fontSize: '14px',
        maxWidth: '70%',
        padding: '0 12px',
        textAlign: 'center',
        wordBreak: 'break-word',
      },
    });
  }

  protected render(): VNode {
    const label = this.props.label || '';
    return h(
      'div',
      { className: 'tu-divider', role: 'separator', title: label },
      [
        h('div', { className: 'tu-divider__line' }),
        h(
          'span',
          { className: 'tu-divider__label' },
          [`${label}`],
          undefined,
          undefined,
          { if: !!label }
        ),
        h('div', { className: 'tu-divider__line' }),
      ]
    );
  }
}
