import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEACH_MODELS, beachPlan, driftwoodPlan, inExhibit } from '../src/beachplan.js';
import { QUALITY, SYSTEM } from '../src/config.js';
import { sandHeight, shoreZ } from '../src/terrain.js';

const plan = beachPlan(QUALITY.desktop, SYSTEM.highTide);

test('scenery stays out of the exhibit, so the nest, tunnel and signs stay clear', () => {
  assert.ok(plan.length > 500);
  assert.deepEqual(plan.filter(({ x, z }) => inExhibit(x, z)), []);
});

test('every planned item uses a model the loader fetches', () => {
  assert.deepEqual(plan.filter(({ model }) => !BEACH_MODELS.includes(model)), []);
});

test('plants grow on dry sand, behind the shore', () => {
  const plants = plan.filter(({ model }) => /Grass|Plant|Bush|Pine/.test(model));
  assert.ok(plants.every(({ x, z }) => z > shoreZ(x) + 20 && sandHeight(x, z) > SYSTEM.highTide));
});

test('pines stay at the sides, clear of the houses in the middle', () => {
  assert.ok(plan.filter(({ model }) => model.startsWith('Pine')).every(({ x }) => Math.abs(x) > 80));
});

test('each quality level gets its own counts, fewest on the headset', () => {
  const count = (quality) => beachPlan(quality, SYSTEM.highTide).length;
  assert.ok(count(QUALITY.desktop) > count(QUALITY.mobile));
  assert.ok(count(QUALITY.mobile) > count(QUALITY.quest));
});

test('the plan is the same every time', () => {
  assert.deepEqual(beachPlan(QUALITY.desktop, SYSTEM.highTide), plan);
});

test('driftwood lies on dry sand just above the high tide line, outside the exhibit', () => {
  const logs = driftwoodPlan(SYSTEM.highTide);
  assert.ok(logs.length > 0);
  assert.ok(logs.every(({ x, y, z }) => !inExhibit(x, z) && y > SYSTEM.highTide && y < SYSTEM.highTide + 2));
});
