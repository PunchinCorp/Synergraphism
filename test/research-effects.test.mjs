import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url), 'utf8'));
const base = read('mechanics'), source = read('source-mechanics');
const graph = createGraph({ ...base, ...source, nodes: [...base.nodes, ...source.nodes], edges: [...base.edges, ...source.edges] });

test('Research 3×11 explains automatic Obtainium and links its calculation to the balance', () => {
  const id = graph.search('Research 3x11')[0].id;
  assert.equal(id, 'research-61');
  const { effects, references } = graph.describe(id);
  const auto = effects.find(e => e.to === 'src-calculate-research-automatic-obtainium');
  assert.match(auto.figures, /0\.5/);
  assert.match(auto.figures, /Challenge 14/);
  assert.match(graph.calculation(auto).formulaExcerpt, /Decimal.max\(researchVal, antVal\)/);
  assert.ok(references.some(e => e.source.startsWith('UpdateVisuals.ts#')));
  assert.ok(graph.neighborhood(id, 2).downstream.some(n => n.id === 'obtainium-balance'));
});

test('Research entries have a described effect or cited disposition, not only bare reads', () => {
  const missing = Object.values(source.catalog.Research).filter(id => !source.catalogDetails[id].unusedSource
    && !graph.describe(id).effects.length);
  assert.deepEqual(missing, []);
});
