import { afterEach, expect, it } from 'bun:test';
import { flushSync } from 'transone';
import { TuDivider } from '../lib/components/Divider';

let divider: TuDivider | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  divider?.unmount();
  container?.remove();
  divider = undefined;
  container = undefined;
});

it('保留分隔线并按受控属性添加或移除标题', () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  divider = new TuDivider({});
  divider.mount(container);

  const separator = container.querySelector('.tu-divider');
  expect(separator?.getAttribute('role')).toBe('separator');
  expect(separator?.querySelectorAll('.tu-divider__line')).toHaveLength(2);
  expect(separator?.querySelector('.tu-divider__label')).toBeNull();

  divider.setProps({ label: '联系信息' });
  flushSync();
  expect(separator?.querySelector('.tu-divider__label')?.textContent).toBe(
    '联系信息'
  );

  divider.setProps({ label: '' });
  flushSync();
  expect(separator?.querySelector('.tu-divider__label')).toBeNull();
  expect(separator?.querySelectorAll('.tu-divider__line')).toHaveLength(2);
});
