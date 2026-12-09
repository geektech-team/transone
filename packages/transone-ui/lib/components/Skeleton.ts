import { Component, each, h, slot, type VNode } from 'transone';
import { numberProp } from './component-props';

export interface TuSkeletonProps {
  /** 加载中显示占位，默认 true。 */
  loading?: boolean;
  /** 占位行数，取 0 到 12 之间的整数，默认 3。 */
  rows?: number;
  avatar?: boolean;
  children?: Array<VNode | string>;
}

interface SkeletonState {
  lines: number[];
}

function skeletonLines(rows: unknown): number[] {
  const count = Math.min(12, Math.max(0, Math.floor(numberProp(rows, 3))));
  return Array.from({ length: count }, (_, index) => index);
}

/** 加载中显示骨架，加载结束后渲染默认插槽。 */
export class TuSkeleton extends Component<TuSkeletonProps, SkeletonState> {
  protected initState(): SkeletonState {
    // 读取初始 rows，使小程序保留省略属性和显式 0 的区别。
    return { lines: this.props.rows === 0 ? [] : [0, 1, 2] };
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-skeleton', {
      selector: '.tu-skeleton',
      properties: { boxSizing: 'border-box', width: '100%' },
    });
    this.styleManager.addStyle('tu-skeleton-placeholder', {
      selector: '.tu-skeleton__placeholder',
      properties: { alignItems: 'flex-start', display: 'flex', width: '100%' },
    });
    this.styleManager.addStyle('tu-skeleton-shape', {
      selector: '.tu-skeleton__avatar, .tu-skeleton__line',
      properties: { background: 'var(--tu-border, #ebedf0)' },
    });
    this.styleManager.addStyle('tu-skeleton-avatar', {
      selector: '.tu-skeleton__avatar',
      properties: {
        borderRadius: '50%',
        flexShrink: '0',
        height: '40px',
        marginRight: '12px',
        width: '40px',
      },
    });
    this.styleManager.addStyle('tu-skeleton-lines', {
      selector: '.tu-skeleton__lines',
      properties: { flex: '1', minWidth: '0' },
    });
    this.styleManager.addStyle('tu-skeleton-line', {
      selector: '.tu-skeleton__line',
      properties: {
        borderRadius: 'var(--tu-radius-sm, 4px)',
        height: '12px',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-skeleton-line-gap', {
      selector: '.tu-skeleton__line--gap',
      properties: { marginTop: '8px' },
    });
    this.styleManager.addStyle('tu-skeleton-short-line', {
      selector: '.tu-skeleton__line--short',
      properties: { width: '65%' },
    });
  }

  protected beforeMount(): void {
    this.syncRows();
  }

  protected onPropsChange(): void {
    this.syncRows();
  }

  protected render(): VNode {
    const loadingProp: unknown = this.props.loading;
    const avatarProp: unknown = this.props.avatar;
    const loading = loadingProp !== false && loadingProp !== 'false';
    const avatar = avatarProp === true || avatarProp === 'true';
    return h('div', { className: 'tu-skeleton' }, [
      loading
        ? h('div', { className: 'tu-skeleton__placeholder' }, [
            h(
              'div',
              { className: 'tu-skeleton__avatar' },
              [],
              undefined,
              undefined,
              { if: avatar }
            ),
            h(
              'div',
              { className: 'tu-skeleton__lines' },
              each(this.state.lines, (line) =>
                h('div', {
                  className: `tu-skeleton__line${line > 0 ? ' tu-skeleton__line--gap' : ''}${line > 0 && line === this.state.lines.length - 1 ? ' tu-skeleton__line--short' : ''}`,
                })
              )
            ),
          ])
        : h('div', { className: 'tu-skeleton__content' }, [slot('default')]),
    ]);
  }

  private syncRows(): void {
    const lines = skeletonLines(this.props.rows);
    if (lines.length !== this.state.lines.length) this.setState({ lines });
  }
}
