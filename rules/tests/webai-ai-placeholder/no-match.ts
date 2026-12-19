// Each ? is a placeholder the statement binds; the rest are named parameters.
export const SQL = 'SELECT id FROM orchestrator_jobs WHERE state = ? LIMIT ?';
export const words = { search: { placeholder: 'words.search.placeholder' }, later: 'for now and later' };
export const notImplemented = (name: string): Error => new Error(`${name}: the plugin does not offer this operation`);
// `new` says the change creates the point rather than meets existing code; UC-6 is held by existing code and tests.
// The kinds a node is too loaded for now: its heavy kinds while it is overloaded, none otherwise.
// A kind that
// for now waits for `memory` is said by name.
export const kinds = ['heavy'];
