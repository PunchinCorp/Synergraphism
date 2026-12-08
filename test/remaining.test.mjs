import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from '../docs/graph.mjs';
const read = name => JSON.parse(readFileSync(new URL(`../docs/${name}.json`, import.meta.url)));

test('each generated section has real source-linked formula inputs', () => {
  const base = read('mechanics');
  const extra = read('source-mechanics');
  assert.equal(extra.revision, base.revision);
  assert.equal(Object.keys(extra.sections).length, 29);
  const graph = createGraph({ ...base, nodes: [...base.nodes, ...extra.nodes], edges: [...base.edges, ...extra.edges] });
  for (const [section, roots] of Object.entries(extra.sections)) {
    assert.ok(roots.length > 0, section);
    for (const id of roots) assert.ok(graph.incoming.get(id)?.length > 0, `${section}: ${id}`);
  }
  assert.equal(graph.search('calculatePurpleHoneyConversionFactor')[0].id, 'src-calculate-purple-honey-conversion-factor');
  const offering = graph.incoming.get('src-calculate-offerings').map(e => e.from);
  assert.ok(offering.includes('src-calculate-offerings-decimal'));
  assert.ok(graph.outgoing.get('src-calculate-offerings').some(e => e.to === 'ant-sac-offerings'));
});
