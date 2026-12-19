import { createHash, timingSafeEqual } from 'node:crypto';

export type Operator = { readonly name: string; readonly token: string };

const digestOf = (text: string): Buffer => createHash('sha256').update(text).digest();
const same = (a: string, b: string): boolean => timingSafeEqual(digestOf(a), digestOf(b));

export function operatorOf(operators: readonly Operator[], presented: string | undefined): Operator | undefined {
  if (presented === undefined) return undefined;
  return operators.find((operator) => same(operator.token, presented));
}
