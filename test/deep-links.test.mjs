import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createGraph } from '../docs/graph.mjs';

const published = '6126030dd57f5818b08a87c4fabb1ddde3e2e0e6ee74c031f14983183d30350e';
const repo = new URL('../', import.meta.url);
const base = JSON.parse(readFileSync(new URL('docs/mechanics.json', repo)));
const generated = JSON.parse(readFileSync(new URL('docs/source-mechanics.json', repo)));
const graph = createGraph({ ...base, ...generated, nodes: [...base.nodes, ...generated.nodes], edges: [...base.edges, ...generated.edges] });

test('all previously published fragments still identify the same mechanic', () => {
  for (const file of ['mechanics.json', 'source-mechanics.json']) {
    const old = JSON.parse(execFileSync('git', ['show', `${published}:docs/${file}`], { cwd: repo, maxBuffer: 10_000_000 }));
    for (const node of old.nodes) {
      const next = graph.byId.get(graph.resolveNodeId(node.id));
      assert.ok(next, node.id);
      if (next.id !== node.id) assert.ok(node.aliases.some(alias => next.aliases.includes(alias)), `${node.id} → ${next.id}`);
    }
  }
  assert.equal(graph.resolveNodeId('src-state-player-researches-51'), 'research-51');
  assert.equal(graph.resolveNodeId('no-such-node'), undefined);
});
