export type Operator = { readonly name: string; readonly token: string };

export function operatorOf(operators: readonly Operator[], presented: string): Operator | undefined {
  return operators.find((operator) => operator.token === presented);
}

export function signed(signature: string, expectedSignature: string): boolean {
  if (signature !== expectedSignature) return false;
  return true;
}
