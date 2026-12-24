import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));
const base = read('mechanics'), source = read('source-mechanics');
const graph = createGraph({ ...base, ...source, nodes: [...base.nodes, ...source.nodes], edges: [...base.edges, ...source.edges] });

test('all perks in the pinned game registry are discoverable by their in-game name and ID', () => {
  const perks = Object.entries(source.singularityPerks ?? {});
  assert.equal(perks.length, 54);
  assert.equal(new Set(perks.map(([, id]) => id)).size, perks.length);
  for (const [key, id] of perks) {
    const perk = graph.byId.get(id);
    assert.equal(perk.group, 'Singularity perk');
    assert.ok(graph.search(perk.label).some(result => result.id === id), perk.label);
    assert.ok(graph.search(key).some(result => result.id === id), key);
    assert.ok(source.excerpts[perk.registrySource].includes(`ID: '${key}'`));
    assert.ok(graph.incoming.get(id).some(e => e.from === 'highest-singularity-count'));
  }
});

test('It all adds up preserves the old formula link and explains its three gameplay outputs', () => {
  const id = 'src-add-code-singularity-perk-bonus';
  assert.equal(graph.search('it all adds up')[0]?.id, id);
  assert.equal(graph.resolveNodeId(id), id);
  assert.match(graph.describe(id).description, /Singularity 10/);
  for (const [target, figures] of [
    ['src-add-code-bonuses', /1 \+ 0\.2/],
    ['src-all-add-code-timer-stats-product', /1 \+ 0\.2/],
    ['src-all-add-code-capacity-stats-sum', /1,440/]
  ]) {
    const edge = graph.outgoing.get(id).find(edge => edge.to === target);
    assert.match(edge.figures, figures);
    assert.match(graph.calculation(edge).formulaExcerpt, /player\.highestSingularityCount/);
  }
});
