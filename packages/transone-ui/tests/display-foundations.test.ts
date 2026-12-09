import { afterEach, describe, expect, it } from 'bun:test';
import { flushSync, h } from 'transone';
import { TuAlert } from '../lib/components/Alert';
import { TuAvatar } from '../lib/components/Avatar';
import { TuSkeleton } from '../lib/components/Skeleton';

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.head.innerHTML = '';
});

function mount(component: TuAlert | TuAvatar | TuSkeleton): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  cleanups.push(() => {
    component.unmount();
    container.remove();
  });
  component.mount(container);
  return container;
}

function requiredElement(
  container: HTMLElement,
  selector: string
): HTMLElement {
  const element = container.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`缺少元素 ${selector}`);
  return element;
}

describe('TuAvatar', () => {
  it('默认圆形 40px，支持文字占位、自定义尺寸和方形样式', () => {
    const avatar = new TuAvatar({ text: '林' });
    const container = mount(avatar);
    const root = requiredElement(container, '.tu-avatar');

    expect(root.style.width).toBe('40px');
    expect(root.className).toContain('tu-avatar--round');
    expect(requiredElement(container, '.tu-avatar__fallback').textContent).toBe(
      '林'
    );

    avatar.setProps({ size: 56, shape: 'square' });
    flushSync();
    expect(root.style.height).toBe('56px');
    expect(root.className).toContain('tu-avatar--square');

    avatar.setProps({ size: '52' as unknown as number });
    flushSync();
    expect(root.style.width).toBe('52px');
  });

  it('图片失败后回退，切换地址会重新加载并忽略已经过期的错误', () => {
    const avatar = new TuAvatar({
      src: '/avatar-a.png',
      text: '林',
      alt: '林雨的头像',
    });
    const container = mount(avatar);
    const first = requiredElement(container, '.tu-avatar__image');
    expect(first.getAttribute('alt')).toBe('林雨的头像');

    first.dispatchEvent(new Event('error'));
    flushSync();
    expect(container.querySelector('.tu-avatar__image')).toBeNull();
    expect(requiredElement(container, '.tu-avatar__fallback').textContent).toBe(
      '林'
    );

    avatar.setProps({ src: '/avatar-b.png' });
    flushSync();
    const second = requiredElement(container, '.tu-avatar__image');
    expect(second.getAttribute('src')).toBe('/avatar-b.png');

    avatar.setProps({ src: '/avatar-a.png' });
    second.dispatchEvent(new Event('error'));
    flushSync();
    const latest = requiredElement(container, '.tu-avatar__image');
    expect(latest).not.toBe(first);
    expect(latest.getAttribute('src')).toBe('/avatar-a.png');
  });
});

describe('TuSkeleton', () => {
  it('默认显示三行占位，加载结束时显示插槽内容，可再次进入加载态', () => {
    const skeleton = new TuSkeleton({
      children: [h('span', { className: 'real-content' }, ['已加载'])],
    });
    const container = mount(skeleton);

    expect(container.querySelectorAll('.tu-skeleton__line')).toHaveLength(3);
    expect(container.querySelector('.real-content')).toBeNull();

    skeleton.setProps({ loading: false });
    flushSync();
    expect(container.querySelector('.tu-skeleton__placeholder')).toBeNull();
    expect(requiredElement(container, '.real-content').textContent).toBe(
      '已加载'
    );

    skeleton.setProps({ loading: true, rows: 2, avatar: true });
    flushSync();
    expect(container.querySelectorAll('.tu-skeleton__line')).toHaveLength(2);
    expect(container.querySelector('.tu-skeleton__avatar')).not.toBeNull();
    expect(container.querySelector('.real-content')).toBeNull();
  });

  it('行数取整数并限制在 0 至 12 行', () => {
    const skeleton = new TuSkeleton({ rows: 15.5 });
    const container = mount(skeleton);
    expect(container.querySelectorAll('.tu-skeleton__line')).toHaveLength(12);

    skeleton.setProps({ rows: -1 });
    flushSync();
    expect(container.querySelectorAll('.tu-skeleton__line')).toHaveLength(0);

    skeleton.setProps({ rows: Infinity });
    flushSync();
    expect(container.querySelectorAll('.tu-skeleton__line')).toHaveLength(3);

    skeleton.setProps({ rows: '2' as unknown as number });
    flushSync();
    expect(container.querySelectorAll('.tu-skeleton__line')).toHaveLength(2);
  });
});

describe('TuAlert', () => {
  it('显示标题和正文，关闭只发事件，由调用方决定是否移除', () => {
    const alert = new TuAlert({
      title: '库存不足',
      description: '请减少购买数量。',
      type: 'warning',
      closable: true,
    });
    const container = mount(alert);
    let closes = 0;
    alert.on('close', () => {
      closes += 1;
    });

    expect(requiredElement(container, '.tu-alert').className).toContain(
      'tu-alert--warning'
    );
    expect(requiredElement(container, '.tu-alert__title').textContent).toBe(
      '库存不足'
    );
    expect(
      requiredElement(container, '.tu-alert__description').textContent
    ).toBe('请减少购买数量。');

    requiredElement(container, '.tu-alert__close').dispatchEvent(
      new Event('click')
    );
    flushSync();
    expect(closes).toBe(1);
    expect(container.querySelector('.tu-alert')).not.toBeNull();

    alert.setProps({ closable: false });
    flushSync();
    expect(container.querySelector('.tu-alert__close')).toBeNull();
  });
});
