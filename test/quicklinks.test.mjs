import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL(`../docs/${name}`, import.meta.url), 'utf8');

test('Power and progress shortcuts lead to player-facing metrics', () => {
  const nav = /<nav class="quicklinks"[^>]*>([\s\S]*?)<\/nav>/.exec(read('index.html'));
  assert.ok(nav);
  const ids = [...nav[1].matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids, ['global-speed', 'ascension-speed', 'cube-payout', 'octeracts', 'src-calculate-golden-quarks', 'highest-corruption-cleared', 'src-state-player-challenge15-exponent', 'highest-singularity-count']);
  const nodes = ['mechanics.json', 'source-mechanics.json'].flatMap(name => JSON.parse(read(name)).nodes);
  for (const id of ids) assert.ok(nodes.some(node => node.id === id), `Missing shortcut target: ${id}`);
});
