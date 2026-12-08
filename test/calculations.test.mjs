import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));
const base = read('mechanics');
const extra = read('source-mechanics');
const graph = createGraph({ ...base, excerpts: extra.excerpts, definitions: extra.definitions, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });

test('every mapped relationship resolves to pinned source evidence', () => {
  for (const edges of graph.outgoing.values()) {
    for (const edge of edges) {
      const { excerpt, formulaExcerpt } = graph.calculation(edge);
      assert.ok(excerpt.trim(), edge.source);
      if (edge.formulaSource || extra.definitions[`${edge.from}:${edge.to}`]) assert.ok(formulaExcerpt.trim(), edge.source);
    }
  }
});

test('the node summary uses the same formulas and figures as the relationship list', () => {
  const edge = graph.describe('ascension-time').effects.find(edge => edge.to === 'cube-multiplier');
  const effect = graph.calculation(edge);
  assert.match(effect.figures, /10 in-game seconds/);
  assert.match(effect.excerpt, /ASCENSION_RESET_THRESHOLD/);
  assert.match(effect.formulaExcerpt, /ASCENSION_RESET_THRESHOLD: 10/);
});

test('an effect whose call site does not contain its formula can cite the definition separately', () => {
  const edge = graph.describe('chronos').effects.find(edge => edge.to === 'raw-speed');
  const effect = graph.calculation(edge);
  assert.match(effect.formulaExcerpt, /ascensionSpeed: 1 \+ 6 \* hept \/ 10000/);
  assert.match(effect.figures, /6 × effective amount/);
});

test('shop references include the definition when there is a single identified upgrade', () => {
  const edge = graph.describe('chronometer').effects.find(edge => edge.to === 'raw-speed');
  const effect = graph.calculation(edge);
  assert.match(effect.formulaSource, /^Shop\.ts#/);
  assert.match(effect.formulaExcerpt, /1 \+ 0\.02 \* n/);
});

test('a shared source range does not assign a shop unlock definition to a rune effect', () => {
  const unlock = graph.outgoing.get('src-effect-get-shop-upgrade-effects-infinite-ascent-rune-unlocked').find(edge => edge.to === 'src-all-quark-stats-product');
  const rune = graph.outgoing.get('src-effect-get-rune-effects-rune-type-infinite-ascent-quark-mult').find(edge => edge.to === unlock.to);
  assert.equal(unlock.source, rune.source);
  assert.match(graph.calculation(unlock).formulaExcerpt, /runeUnlocked/);
  assert.equal(graph.calculation(rune).formulaExcerpt, undefined);
});
