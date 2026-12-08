import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url), 'utf8'));
const base = read('mechanics');
const extra = read('source-mechanics');
const graph = createGraph({ ...base, ...extra, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });

test('every catalog entry has a gameplay relationship or a cited no-effect disposition', () => {
  const gaps = [];
  for (const [group, entries] of Object.entries(extra.catalog)) {
    for (const [key, id] of Object.entries(entries)) {
      const mapped = graph.outgoing.get(id).some(edge => edge.kind !== 'source');
      const disposition = extra.catalogDetails[id]?.unusedSource;
      if (disposition) {
        assert.ok(extra.excerpts[disposition], `${group} / ${key} has no evidence for its no-effect disposition`);
        assert.ok(!mapped, `${group} / ${key} is marked unused but has a mapped effect`);
      }
      if (!mapped && !disposition) gaps.push(`${group} / ${key}`);
    }
  }
  assert.equal(gaps.length, 0, `${gaps.length} catalog entries are still unverified:\n${gaps.join('\n')}`);
});
