const STATES = {
  implement: async () => await import('./states/implement.ts'),
  verify: async () => await import('./states/verify.ts'),
};

export async function stateOf(name: keyof typeof STATES): Promise<unknown> {
  return await STATES[name]();
}
