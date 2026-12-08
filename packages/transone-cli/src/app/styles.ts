import type { Node } from 'typescript';
import { nativeErrorAt } from './errors';

const NAMED_COLORS = new Map([
  ['aqua', '00ffff'],
  ['black', '000000'],
  ['blue', '0000ff'],
  ['fuchsia', 'ff00ff'],
  ['gray', '808080'],
  ['green', '008000'],
  ['grey', '808080'],
  ['lime', '00ff00'],
  ['maroon', '800000'],
  ['navy', '000080'],
  ['olive', '808000'],
  ['orange', 'ffa500'],
  ['purple', '800080'],
  ['red', 'ff0000'],
  ['silver', 'c0c0c0'],
  ['teal', '008080'],
  ['transparent', '00000000'],
  ['white', 'ffffff'],
  ['yellow', 'ffff00'],
]);

/** Normalize CSS RGB(A) strings and integer RGB/ARGB to AARRGGBB. */
export function nativeColor(value: unknown): string | undefined {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
      return undefined;
    }
    return (value <= 0xffffff ? value + 0xff000000 : value)
      .toString(16)
      .padStart(8, '0');
  }
  if (typeof value !== 'string') return undefined;
  const color = value.trim().toLowerCase();
  let hex = NAMED_COLORS.get(color);
  if (color.startsWith('#')) hex = color.slice(1);
  if (!hex || !/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(hex)) {
    return undefined;
  }
  if (hex.length < 5) hex = hex.replace(/./g, (digit) => digit + digit);
  return hex.length === 8 ? hex.slice(6) + hex.slice(0, 6) : `ff${hex}`;
}

export function nativeFontWeight(value: unknown): number | undefined {
  if (typeof value === 'string') {
    const weight = value.trim().toLowerCase();
    if (weight === 'normal') return 400;
    if (weight === 'bold') return 700;
    if (!/^[1-9]00$/.test(weight)) return undefined;
    value = Number(weight);
  }
  if (
    typeof value === 'number' &&
    value >= 100 &&
    value <= 900 &&
    value % 100 === 0
  ) {
    return value;
  }
}

export function nativeStyleValue(
  key: string,
  value: unknown,
  node: Node
): string | number {
  switch (key) {
    case 'color':
    case 'backgroundColor':
      if (nativeColor(value) !== undefined) return value as string | number;
      throw nativeErrorAt(
        node,
        `样式 ${key} 需要有效的十六进制、基本命名颜色或 RGB/ARGB 整数`
      );
    case 'fontWeight':
      if (nativeFontWeight(value) !== undefined)
        return value as string | number;
      throw nativeErrorAt(
        node,
        '样式 fontWeight 只支持 normal、bold 或 100–900（以 100 递增）'
      );
    case 'textAlign': {
      const alignment =
        typeof value === 'string' ? value.trim().toLowerCase() : '';
      if (/^(?:left|start|center|right|end)$/.test(alignment)) return alignment;
      throw nativeErrorAt(
        node,
        '样式 textAlign 只支持 left、start、center、right、end'
      );
    }
    case 'fontSize':
    case 'padding':
    case 'margin':
    case 'width':
    case 'height':
    case 'borderRadius': {
      if (key === 'width' && value === '100%') return value;
      const size =
        typeof value === 'string' && /^\d+(\.\d+)?px$/.test(value)
          ? Number.parseFloat(value)
          : value;
      if (typeof size === 'number' && Number.isFinite(size) && size >= 0) {
        return size;
      }
      const supported =
        key === 'width' ? '非负有限数字、px 或 100%' : '非负有限数字或 px';
      throw nativeErrorAt(node, `样式 ${key} 只支持${supported}`);
    }
    default:
      throw nativeErrorAt(node, `不支持的原生样式属性: ${key}`);
  }
}
