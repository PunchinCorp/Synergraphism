import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph, sourceURL } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url), 'utf8'));
const data = () => {
  const base = read('mechanics');
  const extra = read('source-mechanics');
  return { ...base, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] };
};

test('search finds aliases and internal identifiers', () => {
  const graph = createGraph(data());
  assert.equal(graph.search('  C15 reward ')[0].id, 'c15-speed');
  assert.equal(graph.search('ascensionCounter')[0].id, 'ascension-time');
  assert.deepEqual(graph.search('not a match'), []);
});

test('neighborhood follows the direction of the arrows and can extend two hops', () => {
  const graph = createGraph(data());
  const one = graph.neighborhood('ascension-speed', 1);
  const two = graph.neighborhood('ascension-speed', 2);
  assert.ok(one.upstream.some(({ id }) => id === 'raw-speed'));
  assert.ok(one.downstream.some(({ id }) => id === 'ascension-time'));
  assert.ok(one.downstream.some(({ id, distance }) => id === 'cube-multiplier' && distance === 1));
  assert.ok(!one.downstream.some(({ id }) => id === 'cube-payout'));
  assert.ok(two.downstream.some(({ id, distance }) => id === 'cube-payout' && distance === 2));
  assert.ok(two.upstream.some(({ id }) => id === 'chronometer'));
});

test('Cube Bank separates flat inputs from the C10 multiplier and feeds rewards and automation', () => {
  const graph = createGraph(data());
  const upstream = graph.neighborhood('cube-bank', 2).upstream;
  for (const id of ['cube-bank-base', 'cube-bank-c10-multiplier']) {
    assert.deepEqual(upstream.find(n => n.id === id), { id, distance: 1 });
  }
  for (const id of ['c10-gate', 'finite-descent', 'cube-upgrade-21']) {
    assert.deepEqual(upstream.find(n => n.id === id), { id, distance: 2 });
  }
  const out = new Set(graph.outgoing.get('cube-bank').map(e => e.to));
  assert.deepEqual(out, new Set(['octeracts', 'auto-ascend', 'wow-cubes-gain', 'tesseracts-gain', 'hypercubes-gain', 'platonic-cubes-gain', 'hepteracts-gain']));
});

test('free corruption levels affect scaling, not the unboosted unlock level', () => {
  const graph = createGraph(data());
  const edges = id => graph.outgoing.get(id).map(e => e.to);
  assert.equal(graph.incoming.get('free-corruption-levels')?.length, 13);
  assert.ok(edges('free-corruption-levels').includes('ascension-effective-corruption'));
  assert.ok(edges('free-corruption-levels').includes('active-effective-corruption'));
  assert.ok(!edges('free-corruption-levels').includes('ascension-corruption'));
  assert.ok(edges('ascension-corruption').includes('cube-corruption-unlocks'));
  assert.ok(edges('ascension-effective-corruption').includes('cube-corruption-growth'));
});

test('Global Speed separates ordinary and bypass pools from the ascension clock', () => {
  const graph = createGraph(data());
  assert.equal(graph.incoming.get('global-speed-base')?.length, 19);
  assert.equal(graph.incoming.get('global-speed-bypass')?.length, 7);
  assert.ok(graph.outgoing.get('global-speed').some(e => e.to === 'lower-reset-clocks'));
  assert.ok(!graph.outgoing.get('global-speed').some(e => e.to === 'ascension-time'));
});

test('the ant graph separates sacrifice rewards from Immortal and Reborn ELO', () => {
  const graph = createGraph(data());
  const outgoing = id => graph.outgoing.get(id)?.map(e => e.to) ?? [];
  assert.equal(graph.incoming.get('ant-sacrifice-mult')?.length, 13);
  assert.ok(outgoing('ant-effective-elo').includes('immortal-elo-gain'));
  assert.ok(outgoing('ant-effective-elo').includes('reborn-elo-speed'));
  assert.ok(!outgoing('ant-sacrifice-mult').includes('immortal-elo-gain'));
  assert.ok(outgoing('reborn-elo').includes('ant-speed-raw'));
  assert.ok(!outgoing('immortal-elo').includes('ant-speed-raw'));
});

test('cycles do not reintroduce the selected node and keep both roles', () => {
  const fixture = data();
  fixture.edges.push({ ...fixture.edges.find(e => e.from === 'raw-speed' && e.to === 'ascension-speed'), from: 'ascension-speed', to: 'raw-speed' });
  const { upstream, downstream } = createGraph(fixture).neighborhood('ascension-speed', 2);
  assert.ok(upstream.some(({ id }) => id === 'raw-speed'));
  assert.ok(downstream.some(({ id }) => id === 'raw-speed'));
  assert.ok([...upstream, ...downstream].every(({ id }) => id !== 'ascension-speed'));
});

test('rejects dangling edges, duplicate edges, and bad line references', () => {
  for (const change of [
    d => { d.edges[0].to = 'unknown'; },
    d => { d.edges.push(d.edges[0]); },
    d => { d.edges[0].source = 'Statistics.ts#L0'; }
  ]) {
    const fixture = data();
    change(fixture);
    assert.throws(() => createGraph(fixture), /Invalid or duplicate relationship/);
  }
});

test('links point to the pinned source revision, not a moving branch', () => {
  const { revision } = data();
  assert.match(sourceURL(revision, 'Statistics.ts#L572-L581'), new RegExp(`/blob/${revision}/src/Statistics\\.ts#L572-L581$`));
});
