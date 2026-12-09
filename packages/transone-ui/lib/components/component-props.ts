/** 小程序静态属性可能以字符串传入。 */
export function isTrueProp(value: unknown): boolean {
  return value === true || value === 'true';
}

export function numberProp(value: unknown, fallback: number): number {
  const number =
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number)
    ? number
    : fallback;
}
