import type { NativeLanguage } from './runtime-codegen';
import { nativeColor, nativeFontWeight } from './styles';
import type { NativeStyle } from './types';

const SWIFT_WEIGHTS = [
  'ultraLight',
  'thin',
  'light',
  'regular',
  'medium',
  'semibold',
  'bold',
  'heavy',
  'black',
];
const SWIFT_ALIGNMENT = { Start: 'leading', Center: 'center', End: 'trailing' };

function color(
  value: NonNullable<NativeStyle['color']>,
  language: NativeLanguage
): string {
  const argb = nativeColor(value)!;
  if (language === 'kotlin') return `Color(0x${argb})`;
  if (language === 'ark')
    return `"#${argb.startsWith('ff') ? argb.slice(2) : argb}"`;
  const [alpha, red, green, blue] = argb
    .match(/../g)!
    .map((channel) => Number.parseInt(channel, 16) / 255);
  return `Color(red: ${red}, green: ${green}, blue: ${blue}, opacity: ${alpha})`;
}

function alignment(value: string): 'Start' | 'Center' | 'End' {
  if (value === 'center') return 'Center';
  if (value === 'right' || value === 'end') return 'End';
  return 'Start';
}

function swiftBox(style: NativeStyle, alignText = false): string {
  let output = '';
  if (style.padding !== undefined) output += `.padding(${style.padding})`;
  const frame: string[] = [];
  const fillsWidth = style.width === '100%';
  // Use the available width even when a fixed-width child is wider.
  if (fillsWidth) frame.push('minWidth: 0', 'maxWidth: .infinity');
  else if (style.width !== undefined) frame.push(`width: ${style.width}`);
  if (style.height !== undefined) {
    const height = `height: ${style.height}`;
    if (fillsWidth) output += `.frame(${height})`;
    else frame.push(height);
  }
  if (alignText && style.width !== undefined && style.textAlign) {
    frame.push(`alignment: .${SWIFT_ALIGNMENT[alignment(style.textAlign)]}`);
  }
  if (frame.length) output += `.frame(${frame.join(', ')})`;
  if (style.backgroundColor !== undefined)
    output += `.background(${color(style.backgroundColor, 'swift')})`;
  if (style.borderRadius !== undefined)
    output += `.clipShape(RoundedRectangle(cornerRadius: ${style.borderRadius}))`;
  return output;
}

function swiftMargin(style: NativeStyle): string {
  return style.margin === undefined ? '' : `.padding(${style.margin})`;
}

function swiftText(label: string, style: NativeStyle): string {
  let output = `Text(${label})`;
  const weight = nativeFontWeight(style.fontWeight);
  const swiftWeight =
    weight === undefined ? undefined : SWIFT_WEIGHTS[weight / 100 - 1];
  if (style.fontSize !== undefined) {
    output += `.font(.system(size: ${style.fontSize}${swiftWeight ? `, weight: .${swiftWeight}` : ''}))`;
  } else if (swiftWeight) {
    output += `.fontWeight(.${swiftWeight})`;
  }
  if (style.color !== undefined)
    output += `.foregroundColor(${color(style.color, 'swift')})`;
  if (style.textAlign) {
    const align = SWIFT_ALIGNMENT[alignment(style.textAlign)];
    output += `.multilineTextAlignment(.${align})`;
  }
  return output;
}

function kotlinBox(style: NativeStyle, button = false): string | undefined {
  // Compose applies the first layout modifier on the outside.
  const parts: string[] = [];
  if (style.margin !== undefined) parts.push(`padding(${style.margin}.dp)`);
  if (style.width === '100%') parts.push('fillMaxWidth()');
  else if (style.width !== undefined) parts.push(`width(${style.width}.dp)`);
  if (style.height !== undefined) parts.push(`height(${style.height}.dp)`);
  if (!button) {
    if (style.borderRadius !== undefined)
      parts.push(`clip(RoundedCornerShape(${style.borderRadius}.dp))`);
    if (style.backgroundColor !== undefined)
      parts.push(`background(${color(style.backgroundColor, 'kotlin')})`);
    if (style.padding !== undefined) parts.push(`padding(${style.padding}.dp)`);
  }
  return parts.length ? `modifier = Modifier.${parts.join('.')}` : undefined;
}

function kotlinText(label: string, style: NativeStyle, button = false): string {
  const args = [label];
  if (!button) {
    const modifier = kotlinBox(style);
    if (modifier) args.push(modifier);
    if (style.color !== undefined)
      args.push(`color = ${color(style.color, 'kotlin')}`);
  } else if (style.width !== undefined && style.textAlign) {
    // The label needs the button's available inner width to align a short line.
    args.push('modifier = Modifier.fillMaxWidth()');
  }
  if (style.fontSize !== undefined)
    args.push(`fontSize = ${style.fontSize}.sp`);
  const weight = nativeFontWeight(style.fontWeight);
  if (weight !== undefined) args.push(`fontWeight = FontWeight(${weight})`);
  if (style.textAlign)
    args.push(`textAlign = TextAlign.${alignment(style.textAlign)}`);
  return `Text(${args.join(', ')})`;
}

function arkBox(style: NativeStyle): string {
  let output = '';
  if (style.backgroundColor !== undefined)
    output += `.backgroundColor(${color(style.backgroundColor, 'ark')})`;
  if (style.padding !== undefined) output += `.padding(${style.padding})`;
  // ArkUI resolves percentage widths against the parent's content width before margins.
  if (style.width === '100%' && style.margin) {
    output += `.width("calc(100% - ${2 * style.margin}vp)")`;
  } else if (style.width !== undefined) {
    output += `.width(${JSON.stringify(style.width)})`;
  }
  if (style.height !== undefined) output += `.height(${style.height})`;
  if (style.borderRadius !== undefined)
    output += `.borderRadius(${style.borderRadius}).clip(true)`;
  if (style.margin !== undefined) output += `.margin(${style.margin})`;
  return output;
}

function arkTextStyle(style: NativeStyle): string {
  let output = '';
  if (style.color !== undefined)
    output += `.fontColor(${color(style.color, 'ark')})`;
  if (style.fontSize !== undefined) output += `.fontSize(${style.fontSize})`;
  const weight = nativeFontWeight(style.fontWeight);
  if (weight !== undefined) output += `.fontWeight(${weight})`;
  if (style.textAlign)
    output += `.textAlign(TextAlign.${alignment(style.textAlign)})`;
  return output;
}

export function nativeContainer(
  children: string,
  style: NativeStyle,
  language: NativeLanguage,
  indent: string
): string {
  if (language === 'swift') {
    return `VStack {\n${children}\n${indent}}${swiftBox(style)}${swiftMargin(style)}`;
  }
  if (language === 'kotlin') {
    const modifier = kotlinBox(style);
    return `Column${modifier ? `(${modifier})` : ''} {\n${children}\n${indent}}`;
  }
  return `Column() {\n${children}\n${indent}}${arkBox(style)}`;
}

export function nativeLabel(
  label: string,
  style: NativeStyle,
  language: NativeLanguage
): string {
  if (language === 'swift')
    return swiftText(label, style) + swiftBox(style, true) + swiftMargin(style);
  if (language === 'kotlin') return kotlinText(label, style);
  return `Text(${label})${arkTextStyle(style)}${arkBox(style)}`;
}

export function nativeButton(
  label: string,
  onClick: string,
  style: NativeStyle,
  language: NativeLanguage,
  runtime: boolean,
  indent: string
): string {
  if (language === 'swift') {
    const text = swiftText(label, style);
    const box = swiftBox(style, true);
    const margin = swiftMargin(style);
    if (!box && text === `Text(${label})`) {
      const button = runtime
        ? `Button(${label}, action: ${onClick})`
        : `Button(${label}) ${onClick}`;
      return button + margin;
    }
    return `Button(action: ${onClick}) {\n${indent}  ${text}${box}.contentShape(Rectangle())\n${indent}}.buttonStyle(PlainButtonStyle())${margin}`;
  }
  if (language === 'kotlin') {
    const args = [`onClick = ${onClick}`];
    const modifier = kotlinBox(style, true);
    if (modifier) args.push(modifier);
    if (style.borderRadius !== undefined)
      args.push(`shape = RoundedCornerShape(${style.borderRadius}.dp)`);
    const colors: string[] = [];
    if (style.backgroundColor !== undefined)
      colors.push(`containerColor = ${color(style.backgroundColor, 'kotlin')}`);
    if (style.color !== undefined)
      colors.push(`contentColor = ${color(style.color, 'kotlin')}`);
    if (colors.length)
      args.push(`colors = ButtonDefaults.buttonColors(${colors.join(', ')})`);
    if (style.padding !== undefined)
      args.push(`contentPadding = PaddingValues(${style.padding}.dp)`);
    return `Button(${args.join(', ')}) { ${kotlinText(label, style, true)} }`;
  }
  const normal = '{ type: ButtonType.Normal }';
  const labelWidth = style.width === undefined ? '' : '.width("100%")';
  const button = style.textAlign
    ? `Button(${normal}) {\n${indent}  Text(${label})${arkTextStyle(style)}${labelWidth}\n${indent}}`
    : `Button(${label}${style.borderRadius === undefined ? '' : `, ${normal}`})${arkTextStyle(style)}`;
  return `${button}${arkBox(style)}.onClick(${onClick})`;
}
