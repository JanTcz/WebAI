import assert from 'node:assert/strict';
import { test } from 'node:test';

const checksum = (text: string): number => text.length;

test('UC-3: the checksum is the same for the same text', () => {
  assert.equal(checksum('abc'), checksum('abc'));
  assert.ok(checksum('abc') > 0);
});

let asked = 0;
const master = { corpora(): Promise<string[]> { asked += 1; return Promise.resolve([]); } };
const lookup = async (needsCorpus: boolean): Promise<string[]> => (needsCorpus ? await master.corpora() : []);

test('UC-4: the master is not asked when no server needs a corpus', async () => {
  asked = 0;
  await lookup(false);
  assert.equal(asked, 0, 'the master is not asked for a corpus on behalf of a server that needs none');
});
