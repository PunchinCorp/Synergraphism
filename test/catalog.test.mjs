import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createGraph } from '../docs/graph.mjs';

const read = file => JSON.parse(readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8'));
const base = read('mechanics.json'), source = read('source-mechanics.json');
const graph = createGraph({ ...base, nodes: [...base.nodes, ...source.nodes], edges: [...base.edges, ...source.edges], catalogDetails: source.catalogDetails, excerpts: source.excerpts });

test('indexed catalogs have one searchable, cited mechanic per registry entry', () => {
  for (const [group, count] of [['Research', 200], ['Cube upgrade', 80], ['Platonic upgrade', 20], ['Diamond upgrade', 20], ['Coin upgrade', 25], ['Mythos upgrade', 20], ['Particle upgrade', 20], ['Autobuyer upgrade', 20], ['Generator upgrade', 20]]) {
    const entries = Object.entries(source.catalog[group]);
    assert.equal(entries.length, count, group);
    assert.equal(new Set(entries.map(([, id]) => id)).size, count, group);
    for (const [key, id] of entries) {
      const node = graph.byId.get(id);
      assert.equal(node.group, group);
      assert.ok(node.aliases.includes(key));
      assert.ok(source.excerpts[node.registrySource], key);
    }
  }
  assert.equal(graph.search('Research 8x25')[0].id, 'research-200');
  assert.equal(graph.search('Platonic Upgrade 4x4')[0].id, 'platonic-upgrade-19');
  assert.equal(graph.search('Platonic Upgrade 19')[0].id, 'platonic-upgrade-19');
  assert.equal(graph.search('Prestige Upgrade 1')[0].id, 'upgrade-21');
});

test('Platonic 4×4 goes to both runtime uses and Chronos defines its input', () => {
  const outputs = graph.outgoing.get('platonic-upgrade-19');
  assert.ok(outputs.some(edge => edge.to === 'ambrosia-hyperflux'));
  assert.match(outputs.find(edge => edge.to === 'chronos').figures, /P \/ 750/);
  const speed = graph.outgoing.get('chronos').find(edge => edge.to === 'raw-speed');
  assert.match(speed.figures, /1,000 × \(B \/ 1,000\)/);
});

test('every achievement is selectable and linked to its points award', () => {
  assert.equal(Object.keys(source.catalog.Achievement ?? {}).length, 509);
  assert.equal(Object.keys(source.catalog['Progressive achievement'] ?? {}).length, 15);
  for (const group of ['Achievement', 'Progressive achievement']) for (const id of Object.values(source.catalog[group])) {
    assert.ok(graph.byId.has(id));
    assert.ok(graph.outgoing.get(id).some(edge => edge.to === 'achievement-points' && edge.figures));
  }
  const id = graph.search('AchievementId.Challenge12Tier1')[0].id;
  assert.ok(graph.outgoing.get(id).some(edge => edge.to === 'time-scaling'));
  assert.match(graph.outgoing.get(id).find(edge => edge.to === 'achievement-points').figures, /10/);
});

test('Tesseract producers have separate clickable entries and the production chain', () => {
  const ids = Object.values(source.catalog['Tesseract building'] ?? {});
  assert.equal(ids.length, 5);
  assert.equal(graph.search('Hilbert Space')[0].id, ids[4]);
  for (let i = 4; i >= 0; i--) {
    const edge = graph.outgoing.get(ids[i]).find(edge => edge.to === (ids[i - 1] ?? 'constant-balance'));
    assert.match(edge.figures, /owned \+ generated/);
  }
});

test('Crystal and Constant upgrades and Tesseract blessings trace to calculations', () => {
  for (const [group, count] of [['Crystal upgrade', 5], ['Constant upgrade', 10], ['Tesseract blessing', 10]]) {
    const ids = Object.values(source.catalog[group] ?? {});
    assert.equal(ids.length, count, group);
    for (const id of ids) assert.ok(graph.outgoing.get(id).length, id);
  }
  const levelSix = graph.outgoing.get('constant-upgrade-6').find(edge => edge.to === 'src-compute-free-ant-upgrade-levels');
  assert.match(graph.calculation(levelSix).excerpt, /2000/);
  assert.ok(graph.outgoing.get('crystal-upgrade-4').some(edge => edge.to === 'src-calculate-crystal-exponent'));
  for (const to of ['wow-cubes-gain', 'tesseracts-gain']) {
    const edge = graph.outgoing.get('constant-upgrade-10').find(edge => edge.to === to);
    assert.match(edge.figures, /log₄/);
    assert.match(graph.calculation(edge).excerpt, /Decimal\.log\(player\.ascendShards\.add\(1\), 4\)/);
  }
});

test('Synthesis upgrades are individually selectable and show the consumed effect', () => {
  const entries = source.catalog['Synthesis upgrade'] ?? {};
  assert.equal(Object.keys(entries).length, 4);
  for (const id of Object.values(entries)) {
    const edge = graph.outgoing.get(id).find(edge => /effect|cost|time|Quark/i.test(edge.note));
    assert.ok(edge?.figures && edge.formulaSource, id);
  }
  assert.match(graph.outgoing.get(entries.redAmbrosiaReduction)[0].figures, /2,500 − L/);
});

test('generator upgrades include indexed refinery uses and per-branch uses', () => {
  for (const id of Object.values(source.catalog['Generator upgrade'])) assert.ok(graph.outgoing.get(id).length, id);
  assert.match(graph.outgoing.get('upgrade-107')[0].figures, /0\.15/);
  assert.equal(graph.search('Diamond Upgrade 4x3')[0]?.id, 'upgrade-38');
});

test('Cookie Cx1 maxes exactly the research granted by its runtime loop', () => {
  const cookie = source.catalog['Cube upgrade']['cubeUpgrades[51]'];
  const grants = graph.outgoing.get(cookie).filter(edge => edge.kind === 'conditional' && graph.byId.get(edge.to).group === 'Research');
  assert.deepEqual(grants.map(edge => edge.to), [137, 138, 152, 153, 167, 168, 182, 183, 192, 197, 198].map(i => source.catalog.Research[`researches[${i}]`]));
  assert.ok(grants.every(edge => /researchData\[i\]\.maxLevel/.test(graph.calculation(edge).excerpt)));
});

test('source audit finds consumers outside existing graph roots without labeling them confirmed effects', () => {
  const research = source.catalog.Research['researches[175]'];
  const references = graph.outgoing.get(research).filter(edge => edge.kind === 'source');
  assert.ok(references.some(edge => /Synergism\.ts#/.test(edge.source) && /researches\[175\]/.test(graph.calculation(edge).excerpt)));
  assert.ok(references.every(edge => !edge.figures));
});

test('computed research indices bind to individual challenge caps and weighted factors', () => {
  assert.match(graph.outgoing.get('research-66').find(edge => edge.to === 'transcension-challenge-1-cap')?.figures, /25 \+ 5 × L/);
  assert.match(graph.outgoing.get('research-141').find(edge => edge.to === 'researches-accelerator-late')?.figures, /0\.8 × L/);
  assert.match(graph.outgoing.get('research-200').find(edge => edge.to === 'researches-multiplier-late')?.figures, /0\.01 × L/);
});

test('research table bindings link reset grants, auto-completions and Quark export', () => {
  assert.ok(graph.outgoing.get('research-41').some(edge => edge.to === 'upgrade-88' && edge.kind === 'conditional'));
  assert.match(graph.outgoing.get('research-75').find(edge => edge.to === 'auto-challenge-5-completions')?.figures, /requirement \^ 2\b/);
  assert.match(graph.outgoing.get('research-99').find(edge => edge.to === 'quark-export-rate')?.figures, /1 Quark per hour/);
});

test('indirect runtime effects are linked without inventing effects for unused definitions', () => {
  const entry = (group, key) => source.catalog[group][key];
  const effects = (group, key) => graph.outgoing.get(entry(group, key)).filter(edge => edge.kind !== 'source');
  assert.match(effects('Purple Reactor upgrade', 'paperweight').find(edge => edge.to === 'progressive-achievement-purple-honey-upgrades')?.figures, /0\.3.*20/);
  assert.match(effects('Talisman', 'metaphysics')[0]?.figures, /1\.07/);
  for (const item of ['offeringPotion', 'obtainiumPotion']) {
    const payout = effects('Quark Shop', item)[0]?.figures;
    assert.match(payout, /7,200/);
    assert.match(payout, /manual and automatic.*100 × current balance \+ 1/);
    if (item === 'obtainiumPotion') assert.match(payout, /No Obtainium in Challenge 14/);
  }
  const forge = effects('Forge', 'challenge').find(edge => edge.to === 'c15-live-score');
  assert.match(forge?.figures, /1 \+ E \/ 2,000/);
  assert.match(graph.calculation(forge).excerpt, /hepteractEffective\('challenge'\)/);
  assert.ok(graph.outgoing.get('c15-live-score').some(edge => edge.to === 'src-state-player-challenge15-exponent'));
});
