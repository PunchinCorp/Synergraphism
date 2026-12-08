import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url), 'utf8'));
const base = read('mechanics');
const extra = read('source-mechanics');
const graph = createGraph({ ...base, ...extra, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });

test('browse categories partition the graph and keep source internals separate', () => {
  const sections = graph.browse('');
  assert.equal(sections.flatMap(section => section.nodes).length, graph.byId.size);
  assert.equal(new Set(sections.flatMap(section => section.nodes.map(node => node.id))).size, graph.byId.size);
  assert.ok(sections.find(section => section.id === 'upgrades').nodes.some(node => node.id === 'platonic-upgrade-19'));
  assert.ok(sections.find(section => section.id === 'source').nodes.some(node => node.group === 'Source reference'));
  const [research] = graph.browse('', 'research');
  assert.ok(research.nodes.every(node => node.group === 'Research'));
  const index = label => research.nodes.findIndex(node => node.label === label);
  assert.ok(index('Research 1×2') >= 0 && index('Research 1×2') < index('Research 1×10'));
});

test('search retains aliases and ranking within the active filter', () => {
  assert.equal(graph.browse('Platonic Upgrade 4x4', 'upgrades')[0].nodes[0].id, 'platonic-upgrade-19');
  assert.deepEqual(graph.browse('Platonic Upgrade 4x4', 'research'), []);
  assert.deepEqual(graph.browse('platonicUpgrades[19]')[0].nodes, graph.search('platonicUpgrades[19]'));
});
