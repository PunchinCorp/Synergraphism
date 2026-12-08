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
  assert.match(graph.calculation(rune).formulaExcerpt, /return 1 \+ n \/ 500/);
  assert.match(graph.calculation(rune).formulaSource, /^Runes\.ts#/);
});

test('every generated effect resolves to its mechanic and has an implementation on every use', () => {
  for (const node of extra.nodes.filter(node => node.group === 'Source effect')) {
    assert.ok(graph.incoming.get(node.id).some(edge => edge.kind === 'reads'), node.id);
    for (const edge of graph.outgoing.get(node.id)) {
      assert.ok(graph.calculation(edge).formulaExcerpt?.trim(), `${node.id}:${edge.to}`);
    }
  }
});

test('Citadel shows its three resource multipliers, but no direct Golden Quark bonus', () => {
  for (const id of ['sing-citadel', 'sing-citadel-2']) {
    const effects = graph.describe(id).effects;
    for (const to of ['cube-multiplier', 'src-all-offering-stats-product', 'src-all-obtainium-stats-product']) {
      const effect = graph.calculation(effects.find(edge => edge.to === to));
      assert.match(effect.figures, /floor\(n \/ 10\)/);
      assert.match(effect.formulaExcerpt, /0\.02 \* n/);
    }
    assert.ok(!effects.some(edge => edge.to.includes('golden-quark')));
  }
  assert.ok(graph.outgoing.get('sing-citadel-2').some(edge => edge.to === 'sing-citadel'));
});

test('the existing Citadel Obtainium effect page links back to its upgrade and shows the calculation', () => {
  const id = 'src-effect-get-gq-upgrade-effect-sing-citadel-obtainium-mult';
  assert.ok(graph.incoming.get(id).some(edge => edge.from === 'sing-citadel'));
  const edge = graph.outgoing.get(id).find(edge => edge.to === 'src-all-obtainium-stats-product');
  assert.match(graph.calculation(edge).formulaExcerpt, /Math\.floor\(n \/ 10\)/);
  assert.match(graph.calculation(edge).figures, /floor\(n \/ 10\)/);
});

test('Golden Quarks show the base formula, capped product and actual payout gate', () => {
  const edgeTo = (from, to) => graph.outgoing.get(from).find(edge => edge.to === to);
  const effect = (from, to) => graph.calculation(edgeTo(from, to));
  const product = 'src-all-golden-quark-multiplier-stats-product';
  assert.match(effect('src-calculate-base-golden-quarks', product).figures, /1\.04.*100,000/);
  assert.match(effect(product, 'src-calculate-golden-quarks').figures, /1e300/);
  assert.match(effect('src-calculate-golden-quarks', 'src-singularity-gq-grant').figures, /Antiquities/);
  assert.match(effect('src-effect-get-gq-upgrade-effect-golden-quarks1-golden-quark-mult', product).formulaExcerpt, /1 \+ 0\.1 \* n/);
});
