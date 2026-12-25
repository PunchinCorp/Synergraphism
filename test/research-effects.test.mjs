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

test('all 200 Research pages lead with a gameplay description, not catalog boilerplate', () => {
  const ids = Object.values(source.catalog.Research);
  assert.equal(ids.length, 200);
  for (const id of ids) {
    const { description, effects } = graph.describe(id);
    assert.doesNotMatch(description, /An entry in|player\.researches|Uses its C14-aware/, id);
    assert.ok(description.length > 25, id);
    assert.ok(effects.every(edge => (edge.figures || /\d|two|three/.test(edge.note)) && !/^(if\s*\(|player\.)/.test(edge.note)), id);
  }
});

test('Research 2×6 and 2×7 explain the four-hour increment and link the applied offline cap', () => {
  for (const index of [31, 32]) {
    const detail = graph.describe(`research-${index}`);
    assert.match(detail.description, /4 hours per level/i);
    assert.match(detail.description, /3 days/);
    const cap = detail.effects.find(edge => edge.to === 'verified-offline-progress-time-cap');
    assert.match(graph.calculation(cap).excerpt, /OFFLINE_TIMER_CAP_BUFF/);
    assert.ok(graph.neighborhood(`research-${index}`, 2).downstream.some(node => node.id === 'offline-simulated-time'));
  }
});
