import { Component, h, type VNode } from 'transone';

export type TuAlertType = 'info' | 'success' | 'warning' | 'danger';

export interface TuAlertProps {
  type?: TuAlertType;
  title?: string;
  description?: string;
  /** 显示关闭按钮。点击触发 close，由调用方处理可见性。 */
  closable?: boolean;
}

/** 页面内提示，适合持续展示状态或提醒。 */
export class TuAlert extends Component<TuAlertProps, object> {
  protected initState(): object {
    return {};
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-alert', {
      selector: '.tu-alert',
      properties: {
        alignItems: 'center',
        background: '#eef5ff',
        borderLeft: '3px solid var(--tu-primary, #1677ff)',
        borderRadius: 'var(--tu-radius-sm, 4px)',
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        display: 'flex',
        padding: '10px 12px',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-alert-success', {
      selector: '.tu-alert--success',
      properties: {
        background: '#edfbf3',
        borderLeftColor: 'var(--tu-success, #00b578)',
      },
    });
    this.styleManager.addStyle('tu-alert-warning', {
      selector: '.tu-alert--warning',
      properties: {
        background: '#fff5e8',
        borderLeftColor: 'var(--tu-warning, #ff8f1f)',
      },
    });
    this.styleManager.addStyle('tu-alert-danger', {
      selector: '.tu-alert--danger',
      properties: {
        background: '#fff1f2',
        borderLeftColor: 'var(--tu-danger, #ff3141)',
      },
    });
    this.styleManager.addStyle('tu-alert-content', {
      selector: '.tu-alert__content',
      properties: {
        flex: '1',
        minWidth: '0',
        wordBreak: 'break-word',
      },
    });
    this.styleManager.addStyle('tu-alert-title', {
      selector: '.tu-alert__title',
      properties: { fontSize: '14px', fontWeight: '600', lineHeight: 1.5 },
    });
    this.styleManager.addStyle('tu-alert-description', {
      selector: '.tu-alert__description',
      properties: { fontSize: '13px', lineHeight: 1.5 },
    });
    this.styleManager.addStyle('tu-alert-close', {
      selector: '.tu-alert__close',
      properties: {
        background: 'transparent',
        border: '0',
        color: 'inherit',
        cursor: 'pointer',
        flexShrink: '0',
        fontSize: '13px',
        lineHeight: '20px',
        margin: '0 0 0 8px',
        minHeight: '36px',
        minWidth: '44px',
        padding: '4px',
      },
    });
    this.styleManager.addStyle('tu-alert-close-border', {
      selector: '.tu-alert__close::after',
      properties: { border: 'none' },
    });
  }

  protected render(): VNode {
    const type = this.props.type || 'info';
    const closable: unknown = this.props.closable;
    const showClose = closable === true || closable === 'true';
    return h(
      'div',
      {
        className: `tu-alert tu-alert--${type}`,
        role: type === 'danger' ? 'alert' : 'status',
      },
      [
        h('div', { className: 'tu-alert__content' }, [
          h(
            'div',
            { className: 'tu-alert__title' },
            [`${this.props.title || ''}`],
            undefined,
            undefined,
            { if: !!this.props.title }
          ),
          h(
            'div',
            { className: 'tu-alert__description' },
            [`${this.props.description || ''}`],
            undefined,
            undefined,
            { if: !!this.props.description }
          ),
        ]),
        h(
          'button',
          { className: 'tu-alert__close', type: 'button' },
          ['关闭'],
          { click: () => this.onClose() },
          undefined,
          { if: showClose }
        ),
      ]
    );
  }

  private onClose(): void {
    const closable: unknown = this.props.closable;
    if (closable === true || closable === 'true') this.emit('close');
  }
}
