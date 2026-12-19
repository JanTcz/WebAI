export function kindOf(header: { token?: string; tokenKind: string }): string {
  if (header.token === undefined) return 'none';
  if (header.tokenKind === 'bearer') return 'bearer';
  if (typeof header.token !== 'string') return 'odd';
  return header.token === '' ? 'empty' : 'other';
}

const NO_TOKEN = '';
const kinds = { MinusToken: 41 };
export const isMinus = (operator: number, last: string): boolean => operator === kinds.MinusToken && last !== NO_TOKEN;
