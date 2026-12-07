import { expect, it } from 'bun:test';
import { Component } from '../component';
import { flushSync } from '../reactive';
import { createComponent, slot, type VNode } from '../vnode';

it.each(['default', 'named', 'fallback'] as const)(
  'preserves keyed children through insertion, reordering, and removal in a %s slot',
  (kind) => {
    const mounts: string[] = [];
    const unmounts: string[] = [];
    const slotName = kind === 'default' ? 'default' : 'items';

    class Item extends Component<{ id: string }, { originalId: string }> {
      protected initState() {
        return { originalId: this.props.id };
      }

      protected initStyles() {}

      protected onMounted() {
        mounts.push(this.state.originalId);
      }

      protected onUnmounted() {
        unmounts.push(this.state.originalId);
      }

      protected render(): VNode {
        return {
          tag: 'span',
          children: `${this.props.id}:${this.state.originalId}`,
        };
      }
    }

    class SlotHost extends Component<{ fallback: string[] }> {
      protected initState() {
        return {};
      }

      protected initStyles() {}

      protected render(): VNode {
        return {
          ...slot(slotName),
          children: this.props.fallback.map((id) =>
            createComponent({ component: Item, props: { id }, key: id })
          ),
        };
      }
    }

    class Parent extends Component<object, { ids: string[] }> {
      protected initState() {
        return { ids: ['a', 'b'] };
      }

      protected initStyles() {}

      protected render(): VNode {
        const { ids } = this.state;
        const children =
          kind === 'fallback'
            ? []
            : ids.map((id) => ({
                ...createComponent({ component: Item, props: { id }, key: id }),
                slot: slotName,
              }));
        return createComponent(
          SlotHost,
          { fallback: kind === 'fallback' ? ids : [] },
          children
        );
      }
    }

    const parent = new Parent();
    const container = document.createElement('div');
    const items = () => [...container.querySelectorAll('span')];
    const contents = () => items().map((node) => node.textContent);
    try {
      parent.mount(container);
      const [a, b] = items();
      expect(contents()).toEqual(['a:a', 'b:b']);

      parent.state.ids = ['c', 'a', 'b'];
      flushSync();
      const [c] = items();
      expect(contents()).toEqual(['c:c', 'a:a', 'b:b']);
      expect(items()[1]).toBe(a);
      expect(items()[2]).toBe(b);

      parent.state.ids = ['b', 'c', 'a'];
      flushSync();
      expect(contents()).toEqual(['b:b', 'c:c', 'a:a']);
      expect(items()[0]).toBe(b);
      expect(items()[1]).toBe(c);
      expect(items()[2]).toBe(a);

      parent.state.ids = ['b', 'c'];
      flushSync();
      expect(contents()).toEqual(['b:b', 'c:c']);
      expect(items()[0]).toBe(b);
      expect(items()[1]).toBe(c);
      expect(a.parentNode).toBeNull();
      expect(mounts).toEqual(['a', 'b', 'c']);
      expect(unmounts).toEqual(['a']);
    } finally {
      parent.unmount();
    }
    expect(unmounts).toEqual(['a', 'b', 'c']);
  }
);
