import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';

const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));
const base = read('mechanics');
const extra = read('source-mechanics');
const graph = createGraph({ ...base, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });
const effect = 'src-effect-get-ant-upgrade-effect-ant-upgrades-coins';
const assertPath = (...ids) => {
  for (let index = 1; index < ids.length; index++) {
    const from = ids[index - 1], to = ids[index];
    assert.ok(graph.outgoing.get(from)?.some(edge => edge.to === to), `${from} → ${to}`);
  }
};

test('Galactic Crumbs feed coin production and the tax cap through Fortunae Formicidae', () => {
  assertPath('crumbs', effect, 'src-all-coin-multiplier-stats-product', 'src-calculate-global-coin-multiplier', 'gross-coin-production', 'live-coin-gain');
  assertPath('crumbs', effect, 'src-calculate-flat-tax-cap-increase', 'src-calculate-tax', 'live-coin-gain');
  assert.equal(graph.search('Fortunae Formicidae')[0]?.id, effect);
});

test('Crumbs are spent on ant purchases and contribute to the ant production feedback loop', () => {
  assertPath('crumbs', 'buy-ant-producers');
  assertPath('crumbs', 'buy-ant-upgrades');
  assertPath('crumbs', 'ant-speed-raw', 'ant-speed', 'ant-production', 'crumbs');
  assertPath('crumbs', 'ant-speed-achievements', 'ant-speed-raw');
});
