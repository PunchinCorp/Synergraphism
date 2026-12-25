import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));
const base = read('mechanics');
const extra = read('source-mechanics');
const graph = createGraph({ ...base, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });

test('every node has a description and exactly its direct mapped effects', () => {
  for (const node of graph.byId.values()) {
    const detail = graph.describe(node.id);
    assert.ok(detail.description.trim(), node.id);
    const links = graph.outgoing.get(node.id);
    assert.equal(detail.effects.length + detail.references.length, links.length, node.id);
    assert.deepEqual(new Set([...detail.effects, ...detail.references]), new Set(links), node.id);
  }
});

test('curated descriptions preserve gameplay details and conditional effects', () => {
  const detail = graph.describe('crumbs');
  assert.match(detail.description, /Spendable balance/);
  assert.ok(detail.effects.some(edge => edge.to === 'buy-ant-upgrades' && edge.kind === 'conditional'));
  assert.ok(detail.effects.every(edge => edge.to !== 'gross-coin-production'));
});

test('generated nodes distinguish source references from confirmed gameplay effects', () => {
  const node = extra.nodes.find(node => node.group === 'Source state' && graph.outgoing.get(node.id).length);
  const detail = graph.describe(node.id);
  assert.equal(detail.sourceMapped, true);
  assert.equal(detail.description, node.note);
});

test('generic notes are replaced with specific relationship evidence', () => {
  const detail = graph.describe('ant-speed-achievements');
  assert.match(detail.description, /antSpeed reward/);
  assert.doesNotMatch(detail.description, /Supplies an input to the ant formulas/);
});
