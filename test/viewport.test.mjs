import test from 'node:test';
import assert from 'node:assert/strict';
import { diagramScale, stepDiagramScale, zoomScroll } from '../docs/graph.mjs';

test('fit accounts for both canvas dimensions without enlarging a small map', () => {
  assert.equal(diagramScale(1200, 800, 1200, 400), 0.5);
  assert.equal(diagramScale(1200, 300, 600, 500), 0.5);
  assert.equal(diagramScale(700, 300, 1400, 800), 1);
});

test('zoom reaches its limits and can step up smoothly from a very small fit', () => {
  assert.equal(stepDiagramScale(1, 1), 1.25);
  assert.equal(stepDiagramScale(1.25, -1), 1);
  assert.equal(stepDiagramScale(2.4, 1), 2.5);
  assert.equal(stepDiagramScale(0.21, -1), 0.2);
  assert.equal(stepDiagramScale(0.1, 1, 0.1), 0.125);
});

test('zoom keeps the graph point at the viewport center across centered margins', () => {
  assert.equal(zoomScroll(0, 800, 800, 600, 1200, true), 200);
  assert.equal(zoomScroll(100, 400, 400, 800, 1600), 400);
  assert.equal(zoomScroll(100, 400, 400, 800, 300), 0);
  assert.equal(zoomScroll(100, 400, 450, 800, 1600), 375);
});
