import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));
const base = read('mechanics'), extra = read('source-mechanics');
const graph = createGraph({ ...base, ...extra, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });

test('each Ambrosia upgrade has a named, cited sheet with effects and purchase scaling', () => {
  for (const [group, entries] of Object.entries(extra.ambrosiaCoverage)) for (const [key, id] of Object.entries(entries)) {
    const { upgrade, registrySource } = graph.byId.get(id);
    assert.ok(upgrade?.description, `${group}: ${key} has no upgrade sheet`);
    assert.ok(extra.excerpts[registrySource]);
    assert.ok(upgrade.maxLevel > 0 && upgrade.outputs.length > 0);
    assert.match(extra.excerpts[upgrade.effect.source], /effects:/);
    assert.match(extra.excerpts[upgrade.cost.source], /costFormula:/);
    assert.equal(upgrade.cost.mode, group === 'Ambrosia upgrade' ? 'next' : 'total');
  }
  assert.equal(graph.byId.get('ambrosia-tutorial').label, 'Ambrosia Tutorial Module');
  const twoMind = graph.byId.get(extra.ambrosiaCoverage['Ambrosia upgrade'].twoMind).upgrade;
  assert.equal(twoMind.blueberries, 8);
  assert.equal(twoMind.enchantment.type, 'blueberryCostReduction');
  assert.equal(graph.byId.get('ambrosia-hyperflux').upgrade.redId, undefined);
});

test('all regular Ambrosia enchantments cite the Taxman purchase gate', () => {
  for (const id of Object.values(extra.ambrosiaCoverage['Ambrosia upgrade'])) {
    const { purchaseGateSource } = graph.byId.get(id).upgrade.enchantment;
    assert.match(extra.excerpts[purchaseGateSource] ?? '', /taxmanLastStand\.completions < 1/, id);
  }
});

test('Ambrosia effect links retain IDs and point to their named upgrade sheet', () => {
  const effects = graph.search('getAmbrosiaUpgradeEffects').filter(node => node.upgradeOwner);
  assert.ok(effects.length);
  for (const node of effects) {
    assert.equal(node.group, 'Ambrosia effect');
    assert.ok(graph.byId.get(node.upgradeOwner).upgrade);
    assert.equal(graph.resolveNodeId(node.id), node.id);
  }
  assert.equal(graph.search('ambrosiaTutorial')[0].id, 'ambrosia-tutorial');
  assert.ok(graph.browse('', 'upgrades').flatMap(section => section.nodes).some(node => node.id === 'ambrosia-tutorial'));
});
