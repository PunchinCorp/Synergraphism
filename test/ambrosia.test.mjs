import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));
const curated = read('mechanics');
const source = read('source-mechanics');
const graph = createGraph({ ...curated, ...source, defaultNode: curated.defaultNode, nodes: [...curated.nodes, ...source.nodes], edges: [...curated.edges, ...source.edges] });

test('all pinned Ambrosia upgrades have a canonical node and a mapped, source-linked effect', () => {
  const counts = { 'Ambrosia upgrade': 43, 'Red Ambrosia upgrade': 30, 'Purple Ambrosia upgrade': 12 };
  for (const [group, count] of Object.entries(counts)) {
    const entries = source.ambrosiaCoverage?.[group];
    assert.equal(Object.keys(entries ?? {}).length, count, group);
    assert.equal(new Set(Object.values(entries)).size, count, group);
    for (const [key, id] of Object.entries(entries)) {
      const node = graph.byId.get(id);
      assert.equal(node?.group, group, key);
      assert.ok(node.aliases.includes(key), key);
      assert.ok(graph.outgoing.get(id).some(edge => graph.calculation(edge).formulaExcerpt?.trim()
        || (graph.byId.get(edge.to).group === 'Source effect'
          && graph.outgoing.get(edge.to).some(use => graph.calculation(use).formulaExcerpt?.trim()))), key);
    }
  }
});

test('the free levels, bar fills and reset unlocks map to their gameplay consumers', () => {
  const assertUse = (group, key, target) => {
    const id = source.ambrosiaCoverage[group][key];
    assert.ok(graph.neighborhood(id, 2).downstream.some(row => row.id === target), key);
  };
  assertUse('Ambrosia upgrade', 'ambrosiaFreeCubeUpgrades', 'ambrosia-shop-cubes-levels');
  assertUse('Red Ambrosia upgrade', 'freeTutorialLevels', 'ambrosia-tutorial');
  assertUse('Purple Ambrosia upgrade', 'cancer', 'src-award-red-ambrosia-bar-fills');
  assertUse('Purple Ambrosia upgrade', 'pisces', 'ambrosia-pisces-reset');
});

test('Hyperflux explains both inputs, the neutral case and a worked multiplier', () => {
  const detail = graph.describe('ambrosia-hyperflux');
  assert.match(detail.description, /purchased Hyperflux levels/);
  assert.match(detail.description, /No Ambrosia Upgrades and Sadistic Prequel/);
  assert.ok(graph.incoming.get('ambrosia-hyperflux').some(edge => edge.from === 'platonic-upgrade-19'));
  const reward = graph.calculation(detail.effects.find(edge => edge.to === 'cube-multiplier'));
  assert.match(reward.figures, /1\.07 \^ 50 ≈ 29\.46×/);
  assert.match(reward.figures, /multiplier is 1×/);
});
