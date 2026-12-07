import { CleanupErrors } from '../cleanup';
import type { Renderable, RenderRuntimeContext } from './types';

export function patchChildren(
  element: Element,
  oldChildren: readonly Renderable[],
  newChildren: readonly Renderable[],
  context: RenderRuntimeContext
): { errors: CleanupErrors; keyed: boolean } {
  assertNoDuplicateKeys(oldChildren);
  assertNoDuplicateKeys(newChildren);

  const errors = new CleanupErrors();
  const keyed = oldChildren.every(hasKey) && newChildren.every(hasKey);
  if (keyed) {
    patchKeyedChildren(element, oldChildren, newChildren, context, errors);
  } else {
    patchPositionalChildren(element, oldChildren, newChildren, context, errors);
  }
  // Let callers record the patched children before reporting teardown errors.
  return { errors, keyed };
}

function patchPositionalChildren(
  element: Element,
  oldChildren: readonly Renderable[],
  newChildren: readonly Renderable[],
  context: RenderRuntimeContext,
  errors: CleanupErrors
): void {
  const sharedLength = Math.min(oldChildren.length, newChildren.length);

  for (let index = 0; index < sharedLength; index += 1) {
    const childNode = element.childNodes[index];
    if (!childNode) {
      element.appendChild(context.renderer.mount(newChildren[index], context));
      continue;
    }
    context.renderer.patch(
      oldChildren[index],
      newChildren[index],
      childNode,
      context
    );
  }

  for (let index = sharedLength; index < newChildren.length; index += 1) {
    element.appendChild(context.renderer.mount(newChildren[index], context));
  }

  for (
    let index = oldChildren.length - 1;
    index >= newChildren.length;
    index -= 1
  ) {
    const childNode = element.childNodes[index];
    if (childNode) {
      errors.attempt(() =>
        context.renderer.unmount(oldChildren[index], childNode, context)
      );
      errors.attempt(() => {
        if (childNode.parentNode === element) element.removeChild(childNode);
      });
    }
  }
}

function patchKeyedChildren(
  element: Element,
  oldChildren: readonly Renderable[],
  newChildren: readonly Renderable[],
  context: RenderRuntimeContext,
  errors: CleanupErrors
): void {
  const oldEntries = oldChildren.map((vnode, index) => ({
    vnode,
    node: element.childNodes[index],
    index,
  }));
  const keyedOldEntries = new Map<
    string | number,
    { vnode: Renderable; node: Node; index: number }
  >();
  const usedOldIndexes = new Set<number>();

  oldEntries.forEach((entry) => {
    const key = getVNodeKey(entry.vnode);
    if (key !== undefined && entry.node) {
      keyedOldEntries.set(key, {
        vnode: entry.vnode,
        node: entry.node,
        index: entry.index,
      });
    }
  });

  newChildren.forEach((newChild, newIndex) => {
    const key = getVNodeKey(newChild);
    const oldEntry = key === undefined ? undefined : keyedOldEntries.get(key);
    let nextNode: Node;

    if (oldEntry) {
      nextNode = context.renderer.patch(
        oldEntry.vnode,
        newChild,
        oldEntry.node,
        context
      );
      usedOldIndexes.add(oldEntry.index);
    } else {
      nextNode = context.renderer.mount(newChild, context);
    }

    const referenceNode = element.childNodes[newIndex] ?? null;
    if (nextNode !== referenceNode) {
      element.insertBefore(nextNode, referenceNode);
    }
  });

  oldEntries.forEach((entry) => {
    if (!entry.node || usedOldIndexes.has(entry.index)) {
      return;
    }

    const node = entry.node;
    errors.attempt(() => context.renderer.unmount(entry.vnode, node, context));
    errors.attempt(() => {
      if (node.parentNode === element) element.removeChild(node);
    });
  });
}

function hasKey(child: Renderable): boolean {
  return getVNodeKey(child) !== undefined;
}

function assertNoDuplicateKeys(children: readonly Renderable[]): void {
  const keys = new Set<string | number>();

  children.forEach((child) => {
    const key = getVNodeKey(child);
    if (key === undefined) {
      return;
    }

    if (keys.has(key)) {
      throw new Error(`Duplicate key "${key}"`);
    }

    keys.add(key);
  });
}

function getVNodeKey(vnode: Renderable): string | number | undefined {
  if (typeof vnode === 'string') {
    return undefined;
  }

  return vnode.key;
}
