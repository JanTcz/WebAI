import vm from 'node:vm';

export async function stateOf(name: string): Promise<unknown> {
  return await import(`./states/${name}.ts`);
}

export function evaluate(expression: string, facts: Record<string, unknown>): unknown {
  return vm.runInNewContext(expression, facts);
}
