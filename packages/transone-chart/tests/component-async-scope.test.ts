import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { TcChart } from '../lib/component';
import type { ChartRenderContext } from '../lib/types';
import { MockCanvas } from './mock-canvas';

const originalResizeObserver = globalThis.ResizeObserver;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
const originalRequestFrame = globalThis.requestAnimationFrame;
const originalCancelFrame = globalThis.cancelAnimationFrame;
const originalHosts = new Map(
  ['wx', 'my', 'tt'].map((key) => [key, Reflect.get(globalThis, key)])
);
const components: TcChart[] = [];
let container: HTMLElement;

beforeEach(() => {
  for (const key of originalHosts.keys())
    Reflect.deleteProperty(globalThis, key);
  container = document.createElement('div');
  document.body.appendChild(container);
});
afterEach(() => {
  for (const component of components.splice(0)) component.unmount();
  container.remove();
  globalThis.ResizeObserver = originalResizeObserver;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
  globalThis.requestAnimationFrame = originalRequestFrame;
  globalThis.cancelAnimationFrame = originalCancelFrame;
  for (const [key, value] of originalHosts) {
    if (value === undefined) Reflect.deleteProperty(globalThis, key);
    else Reflect.set(globalThis, key, value);
  }
});

function deferred() {
  let resolve!: (value: ChartRenderContext) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<ChartRenderContext>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
async function drain() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}
function context(canvas: MockCanvas, width = 400): ChartRenderContext {
  return { ctx: canvas, width, height: 300, dpr: 1 };
}

// The lightweight DOM does not implement the native canvas geometry API.
class SizedChart extends TcChart {
  public override getElement(): HTMLCanvasElement | null {
    const element = super.getElement();
    if (element && typeof element.getContext !== 'function') {
      Object.defineProperties(element, {
        getContext: { value: () => null },
        clientWidth: { value: 400 },
        clientHeight: { value: 300 },
      });
    }
    return element;
  }
}

describe('TcChart asynchronous mount scopes', () => {
  for (const outcome of ['resolve', 'reject'] as const) {
    for (const legacy of [false, true])
      it(`recreates the chart after remount and ignores an old context ${outcome}${legacy ? ' without core guardCallback' : ''}`, async () => {
        const pending: ReturnType<typeof deferred>[] = [];
        const component = new SizedChart({
          option: {
            type: 'line',
            xAxis: { labels: ['A'] },
            series: [{ data: [1] }],
          },
          resolve: () => {
            const next = deferred();
            pending.push(next);
            return next.promise;
          },
        });
        if (legacy)
          Object.defineProperty(component, 'guardCallback', {
            value: undefined,
          });
        components.push(component);
        const oldCanvas = new MockCanvas(),
          currentCanvas = new MockCanvas();
        component.mount(container);
        const oldElement = component.getElement();
        component.unmount();
        component.mount(container);
        expect(component.getElement()).not.toBe(oldElement);
        expect(pending).toHaveLength(2);
        pending[1].resolve(context(currentCanvas, 600));
        await drain();
        const current = component.getChart();
        expect(current).not.toBeNull();
        const errorLog = spyOn(console, 'error').mockImplementation(() => {});
        try {
          if (outcome === 'resolve') pending[0].resolve(context(oldCanvas));
          else pending[0].reject(new Error('obsolete canvas'));
          await drain();
          expect(component.getChart()).toBe(current);
          expect(oldCanvas.commands).toEqual([]);
          expect(currentCanvas.of('clearRect').map((args) => args[2])).toEqual([
            600,
          ]);
          expect(errorLog).not.toHaveBeenCalled();
        } finally {
          errorLog.mockRestore();
        }
      });
  }

  for (const legacy of [false, true])
    it(`releases old hover listeners and ignores old resize and retained hover callbacks${legacy ? ' without core guardCallback' : ''}`, async () => {
      const observers: Array<{
        callback: ResizeObserverCallback;
        disconnected: boolean;
      }> = [];
      globalThis.ResizeObserver = class {
        private callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
          observers.push({ callback, disconnected: false });
        }
        observe() {}
        unobserve() {}
        disconnect() {
          observers.find(
            (item) => item.callback === this.callback
          )!.disconnected = true;
        }
      } as unknown as typeof ResizeObserver;
      const timers: Array<() => void> = [];
      globalThis.setTimeout = ((callback: () => void) => {
        timers.push(callback);
        return timers.length;
      }) as unknown as typeof setTimeout;
      globalThis.clearTimeout = (() => {}) as typeof clearTimeout;
      const canvas = new MockCanvas();
      const component = new SizedChart({
        option: {
          type: 'line',
          xAxis: { labels: ['A'] },
          series: [{ data: [1] }],
        },
        resolve: () => context(canvas),
      });
      if (legacy)
        Object.defineProperty(component, 'guardCallback', { value: undefined });
      components.push(component);
      component.mount(container);
      await drain();
      const oldElement = component.getElement()! as HTMLCanvasElement & {
        getListeners(type: string): Array<{ listener: (event: Event) => void }>;
      };
      const oldHover = oldElement.getListeners('mouseleave')[0].listener;
      component.unmount();
      expect(oldElement.getListeners('mousemove')).toHaveLength(0);
      expect(oldElement.getListeners('mouseleave')).toHaveLength(0);
      expect(observers[0].disconnected).toBe(true);
      component.mount(container);
      await drain();
      expect(observers).toHaveLength(2);
      canvas.clear();
      oldHover.call(oldElement, new Event('mouseleave'));
      observers[0].callback([], {} as ResizeObserver);
      for (const timer of timers.splice(0)) timer();
      expect(canvas.commands).toEqual([]);
      component.getElement()!.dispatchEvent(new Event('mouseleave'));
      expect(canvas.of('clearRect')).toHaveLength(1);
      canvas.clear();
      observers[1].callback([], {} as ResizeObserver);
      for (const timer of timers.splice(0)) timer();
      expect(canvas.of('clearRect')).toHaveLength(1);
    });
});

describe('TcChart Web hover frames', () => {
  let callbacks: FrameRequestCallback[];
  let cancelled: number[];

  beforeEach(() => {
    callbacks = [];
    cancelled = [];
    globalThis.requestAnimationFrame = (callback) =>
      callbacks.push(callback) - 1;
    globalThis.cancelAnimationFrame = (handle) => {
      cancelled.push(handle);
    };
  });

  async function mountChart() {
    const component = new TcChart({
      option: {
        type: 'line',
        xAxis: { labels: ['A'] },
        series: [{ data: [1] }],
      },
      resolve: () => context(new MockCanvas()),
    });
    components.push(component);
    component.mount(container);
    await drain();
    return component;
  }

  function canvasGeometry(element: HTMLCanvasElement) {
    const rect = { left: 10, top: 20, width: 400, height: 300 };
    const measure = spyOn({ read: () => rect }, 'read');
    Object.defineProperty(element, 'getBoundingClientRect', { value: measure });
    return { rect, measure };
  }

  function move(element: HTMLCanvasElement, clientX: number, clientY: number) {
    element.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY }));
  }

  it('measures once and applies only the latest coordinates for each frame', async () => {
    const component = await mountChart();
    const element = component.getElement()!;
    const { rect, measure } = canvasGeometry(element);
    const chart = component.getChart()!;
    const resize = spyOn(chart, 'resize');
    const hover = spyOn(chart, 'setHover');

    move(element, 50, 50);
    move(element, 76, 84);
    move(element, 130, 90);
    expect(callbacks).toHaveLength(1);
    expect(measure).not.toHaveBeenCalled();
    expect(hover).not.toHaveBeenCalled();

    Object.assign(rect, { left: 34, top: 31, width: 520, height: 280 });
    callbacks[0](16);
    expect(measure).toHaveBeenCalledTimes(1);
    expect(resize.mock.calls).toEqual([[520, 280]]);
    expect(hover.mock.calls).toEqual([[96, 59]]);

    move(element, 160, 100);
    expect(callbacks).toHaveLength(2);
    callbacks[1](32);
    expect(hover.mock.calls).toEqual([
      [96, 59],
      [126, 69],
    ]);
  });

  it('cancels a pending update on leave without consuming the next hover frame', async () => {
    const component = await mountChart();
    const element = component.getElement()!;
    canvasGeometry(element);
    const chart = component.getChart()!;
    const hover = spyOn(chart, 'setHover');
    const clear = spyOn(chart, 'clearHover');

    move(element, 150, 120);
    element.dispatchEvent(new MouseEvent('mouseleave'));
    expect(cancelled).toEqual([0]);
    expect(clear).toHaveBeenCalledTimes(1);

    move(element, 50, 40);
    callbacks[0](16);
    expect(hover).not.toHaveBeenCalled();
    callbacks[1](32);
    expect(hover.mock.calls).toEqual([[40, 20]]);
  });

  it('cancels an old frame at unmount and ignores its callback after remount', async () => {
    const component = await mountChart();
    const oldElement = component.getElement()!;
    canvasGeometry(oldElement);
    move(oldElement, 100, 100);
    component.unmount();
    expect(cancelled).toEqual([0]);

    component.mount(container);
    await drain();
    const element = component.getElement()!;
    canvasGeometry(element);
    const hover = spyOn(component.getChart()!, 'setHover');
    move(element, 35, 60);
    callbacks[0](16);
    expect(hover).not.toHaveBeenCalled();
    callbacks[1](32);
    expect(hover.mock.calls).toEqual([[25, 40]]);
  });
});
