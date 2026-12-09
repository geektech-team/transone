import { Component, each, h, type VNode } from 'transone';
import { numberProp } from './component-props';

export type TuAvatarShape = 'round' | 'square';

export interface TuAvatarProps {
  src?: string;
  /** 图片缺省或加载失败时显示的文字。 */
  text?: string;
  /** 头像宽高，单位 px，默认 40。 */
  size?: number;
  shape?: TuAvatarShape;
  /** 图片的替代文本，缺省时取 text。 */
  alt?: string;
}

interface AvatarImage {
  source: string;
  request: number;
}

interface AvatarState {
  source: string;
  request: number;
  images: [] | [AvatarImage];
  avatarSize: number;
}

/** 图片头像及文字回退。每次更换地址都创建独立的图片请求。 */
export class TuAvatar extends Component<TuAvatarProps, AvatarState> {
  protected initState(): AvatarState {
    return { source: '', request: 0, images: [], avatarSize: 40 };
  }

  protected initStyles(): void {
    this.styleManager.addStyle('tu-avatar', {
      selector: '.tu-avatar',
      properties: {
        alignItems: 'center',
        background: 'var(--tu-background, #f7f8fa)',
        boxSizing: 'border-box',
        color: 'var(--tu-text, #323233)',
        display: 'inline-flex',
        flexShrink: '0',
        justifyContent: 'center',
        overflow: 'hidden',
        verticalAlign: 'middle',
      },
    });
    this.styleManager.addStyle('tu-avatar-round', {
      selector: '.tu-avatar--round',
      properties: { borderRadius: '50%' },
    });
    this.styleManager.addStyle('tu-avatar-square', {
      selector: '.tu-avatar--square',
      properties: { borderRadius: 'var(--tu-radius-md, 8px)' },
    });
    this.styleManager.addStyle('tu-avatar-image', {
      selector: '.tu-avatar__image',
      properties: {
        display: 'block',
        height: '100%',
        objectFit: 'cover',
        width: '100%',
      },
    });
    this.styleManager.addStyle('tu-avatar-fallback', {
      selector: '.tu-avatar__fallback',
      properties: {
        fontSize: '14px',
        fontWeight: '600',
        maxWidth: '100%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
    });
  }

  protected beforeMount(): void {
    this.syncProps();
  }

  protected onPropsChange(): void {
    this.syncProps();
  }

  protected render(): VNode {
    const size = this.state.avatarSize;
    const images = this.state.images;
    const shape = this.props.shape === 'square' ? 'square' : 'round';
    const alt = this.props.alt || this.props.text || '';
    return h(
      'div',
      {
        className: `tu-avatar tu-avatar--${shape}`,
        style: { width: `${size}px`, height: `${size}px` },
      },
      images.length
        ? each(
            images,
            (image) =>
              h(
                'img',
                {
                  className: 'tu-avatar__image',
                  src: image.source,
                  alt: alt,
                  mode: 'aspectFill',
                  dataRequest: image.request,
                },
                [],
                { error: (event) => this.onImageError(event) }
              ),
            (image) => image.request
          )
        : h('span', { className: 'tu-avatar__fallback', title: alt }, [
            `${this.props.text || '?'}`,
          ])
    );
  }

  private syncProps(): void {
    const source = this.props.src || '';
    const size = numberProp(this.props.size, 40);
    const avatarSize = size > 0 ? size : 40;

    if (this.state.source !== source) {
      const request = this.state.request + 1;
      this.setState({
        source,
        request,
        images: source ? [{ source, request }] : [],
        avatarSize,
      });
    } else if (this.state.avatarSize !== avatarSize) {
      this.setState({ avatarSize });
    }
  }

  private onImageError(event: unknown): void {
    if (
      !event ||
      typeof event !== 'object' ||
      !('currentTarget' in event) ||
      !this.state.images.length ||
      this.state.source !== this.props.src
    ) {
      return;
    }
    const target = event.currentTarget;
    if (!target || typeof target !== 'object' || !('dataset' in target)) return;
    const dataset = target.dataset;
    if (!dataset || typeof dataset !== 'object' || !('request' in dataset))
      return;
    const request = dataset.request;
    if (
      request === this.state.request ||
      request === String(this.state.request)
    ) {
      this.setState({ images: [] });
    }
  }
}
