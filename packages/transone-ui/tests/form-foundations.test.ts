import { afterEach, describe, expect, it } from 'bun:test';
import { flushSync } from 'transone';
import { TuStepper } from '../lib/components/Stepper';
import { TuTextarea } from '../lib/components/Textarea';

const disposers: Array<() => void> = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.head.innerHTML = '';
});

function mount(component: TuTextarea | TuStepper): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  component.mount(host);
  disposers.push(() => {
    component.unmount();
    host.remove();
  });
  return host;
}

function control(host: HTMLElement): HTMLTextAreaElement {
  const textarea = host.querySelector('textarea');
  if (!(textarea instanceof HTMLTextAreaElement)) {
    throw new Error('没有渲染多行输入框');
  }
  return textarea;
}

function stepButton(
  host: HTMLElement,
  direction: 'minus' | 'plus'
): HTMLElement {
  const button = host.querySelector(`.tu-stepper__${direction}`);
  if (!(button instanceof HTMLElement)) {
    throw new Error(`没有渲染步进器按钮 ${direction}`);
  }
  return button;
}

function press(button: HTMLElement): void {
  button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  flushSync();
}

describe('TuTextarea', () => {
  it('按受控值显示换行和计数，归一化 Web 和小程序输入', () => {
    const component = new TuTextarea({
      value: '你好\n世界',
      maxlength: 12,
      showCount: true,
      rows: 4,
      width: '240px',
    });
    const host = mount(component);
    const textarea = control(host);
    const values: unknown[] = [];
    component.on('input', (value) => values.push(value));

    expect(textarea.value).toBe('你好\n世界');
    expect(textarea.getAttribute('maxlength')).toBe('12');
    expect(parseInt(textarea.style.height, 10)).toBeGreaterThan(100);
    expect(host.querySelector<HTMLElement>('.tu-textarea')?.style.width).toBe(
      '240px'
    );
    expect(host.querySelector('.tu-textarea__count')?.textContent).toBe(
      '5 / 12'
    );

    textarea.value = '第一行\n第二行';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(
      new CustomEvent('input', { detail: { value: '小程序\n输入' } })
    );
    expect(values).toEqual(['第一行\n第二行', '小程序\n输入']);
    expect(host.querySelector('.tu-textarea__count')?.textContent).toBe(
      '5 / 12'
    );

    component.setProps({
      value: '另一段\n内容',
      rows: 2,
      maxlength: undefined,
    });
    flushSync();
    expect(textarea.value).toBe('另一段\n内容');
    expect(textarea.getAttribute('maxlength')).toBeNull();
    expect(parseInt(textarea.style.height, 10)).toBeLessThan(100);
    expect(host.querySelector('.tu-textarea__count')?.textContent).toBe('6');
  });

  it('只读保留 Web 选择能力，禁用和只读均拒绝输入事件', () => {
    const component = new TuTextarea({ readonly: true });
    const host = mount(component);
    const textarea = control(host);
    const events: string[] = [];
    for (const name of ['input', 'focus', 'blur']) {
      component.on(name, () => events.push(name));
    }
    expect(textarea.hasAttribute('readonly')).toBe(true);
    expect(textarea.hasAttribute('disabled')).toBe(false);
    expect(host.querySelector('.tu-textarea__count')).toBeNull();

    textarea.dispatchEvent(new Event('focus'));
    textarea.dispatchEvent(new Event('input'));
    textarea.dispatchEvent(new Event('blur'));
    expect(events).toEqual(['focus', 'blur']);

    component.setProps({ disabled: true, readonly: false });
    flushSync();
    expect(textarea.hasAttribute('disabled')).toBe(true);
    textarea.dispatchEvent(new Event('input'));
    expect(events).toEqual(['focus', 'blur']);
  });

  it('在事件边界遵守 maxlength，包括 0 和不截断的默认值', () => {
    const component = new TuTextarea({ maxlength: 3 });
    const textarea = control(mount(component));
    const values: unknown[] = [];
    component.on('input', (value) => values.push(value));
    const input = (value: string): void => {
      textarea.dispatchEvent(new CustomEvent('input', { detail: { value } }));
    };

    input('一😀二');
    component.setProps({ maxlength: 2 });
    flushSync();
    input('一😀二');
    component.setProps({ maxlength: 0 });
    flushSync();
    input('不能输入');
    component.setProps({ maxlength: undefined });
    flushSync();
    const longText = '长'.repeat(200);
    input(longText);
    expect(values).toEqual(['一😀', '一', '', longText]);
  });
});

describe('TuStepper', () => {
  it('处理小数步长但由调用者提交受控值', () => {
    const component = new TuStepper({ value: 0.2, step: 0.1 });
    const host = mount(component);
    const changes: unknown[] = [];
    component.on('change', (value) => changes.push(value));

    press(stepButton(host, 'plus'));
    expect(changes).toEqual([0.3]);
    expect(host.querySelector('.tu-stepper__value')?.textContent).toBe('0.2');

    component.setProps({ value: 0.3 });
    flushSync();
    expect(host.querySelector('.tu-stepper__value')?.textContent).toBe('0.3');
    press(stepButton(host, 'minus'));
    expect(changes).toEqual([0.3, 0.2]);
  });

  it('在上下限处禁用按钮，超过剩余可用步长时停在边界', () => {
    const component = new TuStepper({ min: 2, max: 5, step: 4 });
    const host = mount(component);
    const changes: unknown[] = [];
    component.on('change', (value) => changes.push(value));

    expect(host.querySelector('.tu-stepper__value')?.textContent).toBe('2');
    expect(stepButton(host, 'minus').hasAttribute('disabled')).toBe(true);
    press(stepButton(host, 'minus'));
    press(stepButton(host, 'plus'));
    expect(changes).toEqual([5]);

    component.setProps({ value: 9 });
    flushSync();
    expect(host.querySelector('.tu-stepper__value')?.textContent).toBe('5');
    expect(stepButton(host, 'plus').hasAttribute('disabled')).toBe(true);
    press(stepButton(host, 'plus'));
    press(stepButton(host, 'minus'));
    expect(changes).toEqual([5, 2]);
  });

  it('禁用、倒置边界与非有限值均产生可预测的结果', () => {
    const component = new TuStepper({
      min: 3,
      max: 2,
      value: Number.NaN,
      step: 0,
    });
    const host = mount(component);
    const changes: unknown[] = [];
    component.on('change', (value) => changes.push(value));
    for (const direction of ['minus', 'plus'] as const) {
      const button = stepButton(host, direction);
      expect(button.hasAttribute('disabled')).toBe(true);
      press(button);
    }
    expect(changes).toEqual([]);
    expect(host.querySelector('.tu-stepper__value')?.textContent).toBe('3');

    component.setProps({ min: 0, value: 1, max: undefined, disabled: true });
    flushSync();
    press(stepButton(host, 'plus'));
    expect(changes).toEqual([]);
    component.setProps({ disabled: false });
    flushSync();
    press(stepButton(host, 'plus'));
    expect(changes).toEqual([2]);
  });
});
