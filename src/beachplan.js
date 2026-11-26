// Pure: where each plant, tree and rock from the Stylized Nature MegaKit goes on the beach.
// Nothing here touches three.js, so the plan can be tested in Node.
import { sandHeight, shoreZ, waterlineZ } from './terrain.js';

const seeded = (start) => {
  let state = start;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

// The exhibit: the nest, the tunnel, the signs and where visitors start. Scenery stays out so nothing hides the project.
export const inExhibit = (x, z) => x > -24 && x < 26 && z < 33;

const BEACH_HALF_WIDTH = 140; // Most visitors stay near the exhibit, so the scenery does too.

// Scatters `count` items over a band measured from the shoreline, skipping the exhibit.
const band = ({ seed, count, models, from, to, scale: [small, large], halfWidth = BEACH_HALF_WIDTH, keep = () => true }) => {
  const random = seeded(seed);
  const items = [];
  for (let tries = 0; items.length < count && tries < count * 20; tries += 1) {
    const x = (random() - 0.5) * 2 * halfWidth;
    const z = shoreZ(x) + from + random() * (to - from);
    const pick = models[Math.floor(random() * models.length)];
    const scale = small + random() * (large - small);
    const turn = random() * Math.PI * 2;
    if (!inExhibit(x, z) && keep(x, z)) items.push({ model: pick, x, y: sandHeight(x, z), z, turn, tilt: 0, roll: 0, scale });
  }
  return items;
};

// Vines and dune grass grow in patches, so they cluster around centres on the upper beach.
const patches = ({ seed, count, perPatch, models, from, to, spread, scale: [small, large], halfWidth }) => {
  const random = seeded(seed);
  const centres = band({ seed: seed + 1, count: Math.ceil(count / perPatch), models, from, to, scale: [1, 1], halfWidth });
  return centres.flatMap((centre) => Array.from({ length: perPatch }, () => {
    const x = centre.x + (random() - 0.5) * spread;
    const z = centre.z + (random() - 0.5) * spread;
    return { model: models[Math.floor(random() * models.length)], x, y: sandHeight(x, z), z, turn: random() * Math.PI * 2, tilt: 0, roll: 0, scale: small + random() * (large - small) };
  })).filter(({ x, z }) => !inExhibit(x, z)).slice(0, count);
};

// A few weathered dead trees at the back of the beach. Fixed spots, so they frame the view the same way every time.
const SNAGS = [
  { x: -48, fromShore: 25, turn: 0.4, scale: 0.42 },
  { x: 54, fromShore: 30, turn: 2.1, scale: 0.36 },
  { x: -96, fromShore: 36, turn: 4.0, scale: 0.46 },
];

// Driftwood logs washed up just above the high tide line, clear of the exhibit.
const DRIFTWOOD = [
  { x: 31, aboveTide: 2.5, turn: 0.35, length: 3.2 },
  { x: 47, aboveTide: 1.6, turn: -0.5, length: 2.1 },
  { x: -52, aboveTide: 2.2, turn: 2.6, length: 2.7 },
];

// A small pile of sandy rocks at the water's edge, west of the exhibit.
const ROCK_PILE = { x: -34, spread: 4.5, count: 7 };

export const beachPlan = (counts, highTide) => {
  const tideLevel = highTide + 0.22;
  const rocks = seeded(71);
  const pileZ = waterlineZ(ROCK_PILE.x, tideLevel) - 1;
  return [
    // Most dune grass grows on the ridge of dunes in front of the houses, with a few clumps further down the beach.
    ...patches({ seed: 101, count: Math.round(counts.duneGrass * 0.8), perPatch: 12, models: ['Grass_Wispy_Tall', 'Grass_Wispy_Short'], from: 26.5, to: 72.5, spread: 5, scale: [0.5, 0.95], halfWidth: 110 }),
    ...patches({ seed: 111, count: Math.round(counts.duneGrass * 0.2), perPatch: 6, models: ['Grass_Wispy_Short'], from: 22, to: 27, spread: 3, scale: [0.4, 0.75] }),
    ...patches({ seed: 202, count: counts.vines, perPatch: 6, models: ['Plant_7'], from: 22, to: 41.5, spread: 5, scale: [0.7, 1.3] }),
    ...band({ seed: 303, count: counts.yuccas, models: ['Plant_1'], from: 23.5, to: 83.5, scale: [0.6, 1.0] }),
    ...band({ seed: 404, count: counts.bushes, models: ['Bush_Common_Flowers'], from: 52.5, to: 108.5, scale: [0.6, 1.0] }),
    // Pines stay at the sides, so they never hide the houses whose lights the story is about.
    ...band({ seed: 505, count: counts.pines, models: ['Pine_1', 'Pine_5'], from: 68.5, to: 98.5, scale: [0.6, 0.9], keep: (x) => Math.abs(x) > 80 }),
    ...band({ seed: 606, count: counts.pebbles, models: ['Pebble_Round_1', 'Pebble_Round_3'], from: -2, to: 9, scale: [0.25, 0.6], halfWidth: 160 }),
    ...SNAGS.map(({ x, fromShore, turn, scale }) => {
      const z = shoreZ(x) + fromShore;
      return { model: 'DeadTree_4', x, y: sandHeight(x, z) - 0.2, z, turn, tilt: 0, roll: 0, scale };
    }),
    ...Array.from({ length: ROCK_PILE.count }, (_, i) => {
      const x = ROCK_PILE.x + (rocks() - 0.5) * ROCK_PILE.spread;
      const z = pileZ + (rocks() - 0.5) * ROCK_PILE.spread;
      const scale = i < 3 ? 0.45 + rocks() * 0.2 : 0.2 + rocks() * 0.15;
      // The rocks sit part-way into the sand, as if the tide had settled them.
      return { model: ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'][i % 3], x, y: sandHeight(x, z) - scale * 0.5, z, turn: rocks() * 6.28, tilt: (rocks() - 0.5) * 0.4, roll: (rocks() - 0.5) * 0.4, scale };
    }),
  ];
};

export const driftwoodPlan = (highTide) => DRIFTWOOD.map(({ x, aboveTide, turn, length }) => {
  const z = waterlineZ(x, highTide + 0.22) + aboveTide;
  return { x, y: sandHeight(x, z), z, turn, length };
});

export const BEACH_MODELS = [
  'Grass_Wispy_Tall', 'Grass_Wispy_Short', 'Plant_7', 'Plant_1', 'Bush_Common_Flowers', 'Pine_1', 'Pine_5',
  'Pebble_Round_1', 'Pebble_Round_3', 'DeadTree_4', 'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3',
];
