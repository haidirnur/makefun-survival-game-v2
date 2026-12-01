// LAST EMBER v2 — the valley itself: terrain, plants, rocks, the pond, the
// clock that turns day into night, the weather, and the particles that sell
// the mood (butterflies by day, smoke over the fire, fireflies and stars at
// night, drifting leaves, rain). One seed grows one valley.
import { DAY_LENGTH, DAYLIGHT, WORLD, WORLD_GEN } from './config.js';
import { chance, clamp, distance, intRange, mulberry32, pick, range, smoothstep } from './random.js';

const GRASS_DARK = '#6b9a4a';
const GRASS_LIGHT = '#8ab863';

/** The kinds of tree the valley grows. */
export const TREE_KINDS = ['pine', 'pine', 'pine', 'oak', 'birch', 'willow', 'dead'];

/** Build a fresh world from a seed. Everything placed is deterministic. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng: mulberry32(seed ^ 0x9e3779b9), // ambient rolls (weather, particles): seeded, so shots repeat
    clock: 6, // seconds into the 120 s day; 6 s is just after dawn
    day: 1,
    weather: 'clear',
    weatherTimer: 40,
    rain: 0,
    trees: [],
    bushes: [],
    rocks: [],
    mushrooms: [],
    herbs: [],
    flowers: [],
    grass: [],
    pebbles: [],
    lilies: [],
    reeds: [],
    fish: [],
    campfires: [],
    shelters: [],
    projectiles: [],
    particles: [],
    floaters: [], // floating "+3 Wood" / "−12" text, rising and fading
    clouds: [],
    shootingStar: null, // a rare streak across the night sky
    shake: 0, // camera shake, set on a bite, decays to zero
    message: null,
    messageTimer: 0,
  };
  scatterTrees(world, rng);
  scatterBushes(world, rng);
  scatterRocks(world, rng);
  scatterMushrooms(world, rng);
  scatterHerbs(world, rng);
  scatterFlowers(world, rng);
  scatterGrass(world, rng);
  scatterPebbles(world, rng);
  scatterPondLife(world, rng);
  scatterPatches(world, rng);
  for (let i = 0; i < 6; i += 1) {
    world.clouds.push({
      x: range(rng, 0, WORLD.width),
      y: range(rng, 0, WORLD.height * 0.45),
      speed: range(rng, 6, 14),
      scale: range(rng, 0.7, 1.6),
      shade: range(rng, 0, 1),
    });
  }
  return world;
}

function farFromClearings(x, y) {
  return WORLD_GEN.clearings.every((c) => distance(x, y, c.x, c.y) > c.r + 40);
}

function inPond(x, y) {
  const p = WORLD_GEN.pond;
  const dx = (x - p.x) / p.rx;
  const dy = (y - p.y) / p.ry;
  return dx * dx + dy * dy < 1.15;
}

function placeOnLand(rng, margin) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = range(rng, margin, WORLD.width - margin);
    const y = range(rng, margin, WORLD.height - margin);
    if (farFromClearings(x, y) && !inPond(x, y)) return { x, y };
  }
  return { x: range(rng, 200, WORLD.width - 200), y: range(rng, 200, WORLD.height - 200) };
}

/** Meadow patches: fixed darker/lighter grass blobs that read as terrain. */
function scatterPatches(world, rng) {
  world.patches = [];
  for (let i = 0; i < 90; i += 1) {
    world.patches.push({
      x: range(rng, 0, WORLD.width),
      y: range(rng, 0, WORLD.height),
      rx: range(rng, 40, 130),
      ry: range(rng, 25, 70),
      rot: range(rng, 0, Math.PI),
      color: rng() < 0.5 ? GRASS_DARK : GRASS_LIGHT,
    });
  }
}

function scatterTrees(world, rng) {
  for (let i = 0; i < WORLD_GEN.trees; i += 1) {
    const { x, y } = placeOnLand(rng, 90);
    world.trees.push({
      x, y,
      kind: pick(rng, TREE_KINDS),
      size: range(rng, 0.85, 1.3),
      sway: range(rng, 0, Math.PI * 2),
      hits: 0,
      stump: false,
      regrowAt: 0,
      shake: 0, // a fresh chop rattles the canopy for a moment
    });
  }
  // A ring of pines frames the pond so the water reads in screenshots.
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    world.trees.push({
      x: WORLD_GEN.pond.x + Math.cos(a) * (WORLD_GEN.pond.rx + 70),
      y: WORLD_GEN.pond.y + Math.sin(a) * (WORLD_GEN.pond.ry + 70),
      kind: 'pine',
      size: range(rng, 1.0, 1.25),
      sway: range(rng, 0, Math.PI * 2),
      hits: 0,
      stump: false,
      regrowAt: 0,
      shake: 0,
    });
  }
  // Willows droop over the pond's edge; dead trees stand grey and bare.
  for (let i = 0; i < WORLD_GEN.willows; i += 1) {
    const a = (i / WORLD_GEN.willows) * Math.PI * 2 + 1.1;
    world.trees.push({
      x: WORLD_GEN.pond.x + Math.cos(a) * (WORLD_GEN.pond.rx + 40),
      y: WORLD_GEN.pond.y + Math.sin(a) * (WORLD_GEN.pond.ry + 42),
      kind: 'willow',
      size: range(rng, 1.0, 1.2),
      sway: range(rng, 0, Math.PI * 2),
      hits: 0,
      stump: false,
      regrowAt: 0,
      shake: 0,
    });
  }
  for (let i = 0; i < WORLD_GEN.deadTrees; i += 1) {
    const { x, y } = placeOnLand(rng, 90);
    world.trees.push({
      x, y,
      kind: 'dead',
      size: range(rng, 0.9, 1.2),
      sway: range(rng, 0, Math.PI * 2),
      hits: 0,
      stump: false,
      regrowAt: 0,
      shake: 0,
    });
  }
}

function scatterBushes(world, rng) {
  for (let i = 0; i < WORLD_GEN.bushes; i += 1) {
    const { x, y } = placeOnLand(rng, 80);
    world.bushes.push({ x, y, berries: intRange(rng, 2, 4), size: range(rng, 0.9, 1.2) });
  }
}

function scatterRocks(world, rng) {
  for (let i = 0; i < WORLD_GEN.rocks; i += 1) {
    const { x, y } = placeOnLand(rng, 70);
    // The first few rocks are boulders: three hits, four stone.
    const boulder = i < WORLD_GEN.boulders;
    world.rocks.push({
      x, y,
      hits: 0,
      size: boulder ? range(rng, 1.5, 1.9) : range(rng, 0.8, 1.35),
      shade: range(rng, 0, 1),
      boulder,
    });
  }
}

function scatterMushrooms(world, rng) {
  for (let i = 0; i < WORLD_GEN.mushrooms; i += 1) {
    const { x, y } = placeOnLand(rng, 70);
    // A few mushrooms glow blue after dark.
    world.mushrooms.push({ x, y, taken: false, size: range(rng, 0.8, 1.2), glow: i < WORLD_GEN.glowshrooms });
  }
}

/** Healing herbs: green sprigs, one per pick, back at dawn. */
function scatterHerbs(world, rng) {
  for (let i = 0; i < WORLD_GEN.herbs; i += 1) {
    const { x, y } = placeOnLand(rng, 70);
    world.herbs.push({ x, y, taken: false, size: range(rng, 0.9, 1.2), phase: range(rng, 0, Math.PI * 2) });
  }
}

function scatterFlowers(world, rng) {
  for (let i = 0; i < WORLD_GEN.flowers; i += 1) {
    const { x, y } = placeOnLand(rng, 50);
    world.flowers.push({
      x, y,
      color: pick(rng, ['#e8e36a', '#d96a8b', '#f2f2f2', '#c98ad9', '#e8862e', '#7fb069']),
      phase: range(rng, 0, Math.PI * 2),
      tall: chance(rng, 0.3),
    });
  }
}

function scatterGrass(world, rng) {
  for (let i = 0; i < WORLD_GEN.grassTufts; i += 1) {
    const { x, y } = placeOnLand(rng, 40);
    world.grass.push({ x, y, lean: range(rng, -0.3, 0.3), tall: range(rng, 6, 13) });
  }
}

/** Pebbles and twigs: small ground dressing that breaks up flat grass. */
function scatterPebbles(world, rng) {
  for (let i = 0; i < WORLD_GEN.pebbles; i += 1) {
    const { x, y } = placeOnLand(rng, 40);
    world.pebbles.push({
      x, y,
      kind: chance(rng, 0.5) ? 'pebble' : 'twig',
      size: range(rng, 0.7, 1.4),
      rot: range(rng, 0, Math.PI),
    });
  }
}

/** Lily pads, reeds and fish: the pond is a place now, not a blue ellipse. */
function scatterPondLife(world, rng) {
  const p = WORLD_GEN.pond;
  for (let i = 0; i < WORLD_GEN.lilies; i += 1) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 0.2, 0.75);
    world.lilies.push({
      x: p.x + Math.cos(a) * p.rx * r,
      y: p.y + Math.sin(a) * p.ry * r,
      size: range(rng, 10, 18),
      phase: range(rng, 0, Math.PI * 2),
      bloom: chance(rng, 0.4),
    });
  }
  for (let i = 0; i < WORLD_GEN.reeds; i += 1) {
    const a = (i / WORLD_GEN.reeds) * Math.PI * 2 + range(rng, -0.2, 0.2);
    world.reeds.push({
      x: p.x + Math.cos(a) * (p.rx + 8),
      y: p.y + Math.sin(a) * (p.ry + 8),
      tall: range(rng, 22, 34),
      phase: range(rng, 0, Math.PI * 2),
    });
  }
  for (let i = 0; i < WORLD_GEN.fish; i += 1) {
    world.fish.push({
      a: range(rng, 0, Math.PI * 2),
      speed: range(rng, 0.1, 0.22),
      rx: range(rng, 60, 150),
      ry: range(rng, 30, 80),
      size: range(rng, 7, 10),
    });
  }
}

/** Daylight 0..1 for the current clock: 1 at noon, 0 in deep night. */
export function daylightAt(clock) {
  if (clock < DAYLIGHT.dawnEnd) return smoothstep(0, DAYLIGHT.dawnEnd, clock) * 0.9 + 0.1;
  if (clock < DAYLIGHT.duskStart) return 1;
  if (clock < DAYLIGHT.nightStart) return 1 - smoothstep(DAYLIGHT.duskStart, DAYLIGHT.nightStart, clock);
  if (clock < DAYLIGHT.nightEnd) return 0;
  return smoothstep(DAYLIGHT.nightEnd, DAY_LENGTH, clock);
}

/** Human name for the time of day, shown on the clock dial. */
export function phaseName(clock) {
  if (clock < DAYLIGHT.dawnEnd) return 'DAWN';
  if (clock < DAYLIGHT.duskStart) return 'DAY';
  if (clock < DAYLIGHT.nightStart) return 'DUSK';
  if (clock < DAYLIGHT.nightEnd) return 'NIGHT';
  return 'DAWN';
}

/** True while the sun is down enough for wolves to hunt. */
export function isNight(clock) {
  return daylightAt(clock) < 0.25;
}

/** Advance the clock, the weather and the regrowth. Returns events for the loop. */
export function updateWorld(world, dt, events) {
  const rng = world.rng;
  const before = world.clock;
  world.clock += dt;
  if (world.clock >= DAY_LENGTH) {
    world.clock -= DAY_LENGTH;
    world.day += 1;
    events.push({ type: 'dawn', day: world.day });
    regrowOvernight(world);
  }
  if (before < DAYLIGHT.duskStart && world.clock >= DAYLIGHT.duskStart) events.push({ type: 'dusk' });
  if (before < DAYLIGHT.nightStart && world.clock >= DAYLIGHT.nightStart) events.push({ type: 'night' });

  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0) {
    world.weatherTimer = range(rng, 35, 70);
    const roll = rng();
    world.weather = roll < 0.22 ? 'rain' : roll < 0.45 ? 'cloudy' : 'clear';
  }
  const targetRain = world.weather === 'rain' ? 1 : 0;
  world.rain += clamp(targetRain - world.rain, -dt * 0.4, dt * 0.4);

  for (const cloud of world.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > WORLD.width + 200) cloud.x = -200;
  }
  for (const fire of world.campfires) {
    fire.fuel -= dt;
    if (rng() < dt * 14) {
      world.particles.push({
        kind: 'ember', x: fire.x + range(rng, -8, 8), y: fire.y - 6,
        vx: range(rng, -6, 6), vy: range(rng, -34, -18),
        life: range(rng, 0.5, 1.1), maxLife: 1.1, size: range(rng, 1.5, 3),
      });
    }
    if (rng() < dt * 3) {
      world.particles.push({
        kind: 'smoke', x: fire.x + range(rng, -4, 4), y: fire.y - 26,
        vx: range(rng, -4, 8), vy: range(rng, -22, -14),
        life: range(rng, 1.6, 2.6), maxLife: 2.6, size: range(rng, 5, 9),
      });
    }
  }
  world.campfires = world.campfires.filter((f) => f.fuel > 0);
  for (const tree of world.trees) if (tree.shake > 0) tree.shake -= dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 2.2);
  updateParticles(world, dt);
  updateFloaters(world, dt);
  if (world.messageTimer > 0) {
    world.messageTimer -= dt;
    if (world.messageTimer <= 0) world.message = null;
  }
}

function updateParticles(world, dt) {
  const rng = world.rng;
  const night = isNight(world.clock);
  const daylight = daylightAt(world.clock);
  if (night && rng() < dt * 6) {
    world.particles.push({
      kind: 'firefly', x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height),
      vx: range(rng, -12, 12), vy: range(rng, -8, 8),
      life: range(rng, 2, 4), maxLife: 4, size: 2, phase: range(rng, 0, 6),
    });
  }
  if (!night && rng() < dt * 3) {
    world.particles.push({
      kind: 'leaf', x: range(rng, 0, WORLD.width), y: -10,
      vx: range(rng, -14, 6), vy: range(rng, 16, 30),
      life: range(rng, 6, 10), maxLife: 10, size: range(rng, 3, 5),
      phase: range(rng, 0, 6),
    });
  }
  // Butterflies drift over the meadow in daylight, never at night.
  if (daylight > 0.7 && rng() < dt * 1.2) {
    world.particles.push({
      kind: 'butterfly', x: range(rng, 0, WORLD.width), y: range(rng, 200, WORLD.height),
      vx: range(rng, -20, 20), vy: range(rng, -14, 6),
      life: range(rng, 5, 9), maxLife: 9, size: range(rng, 4, 6),
      phase: range(rng, 0, 6),
      color: pick(rng, ['#e8e36a', '#d96a8b', '#f2f2f2', '#c98ad9']),
    });
  }
  // A shooting star, rarely, on a clear night.
  if (night && !world.shootingStar && world.weather === 'clear' && rng() < dt * 0.05) {
    world.shootingStar = {
      x: range(rng, 200, WORLD.width - 200),
      y: range(rng, 60, 300),
      vx: range(rng, 500, 700),
      vy: range(rng, 120, 200),
      life: 0.9,
    };
  }
  if (world.shootingStar) {
    const s = world.shootingStar;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) world.shootingStar = null;
  }
  if (world.rain > 0.3 && rng() < dt * 40) {
    world.particles.push({
      kind: 'rain', x: range(rng, 0, WORLD.width), y: -10,
      vx: -40, vy: 420, life: 1.6, maxLife: 1.6, size: 1,
    });
  }
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.kind === 'leaf') p.x += Math.sin(p.life * 2 + p.phase) * 12 * dt;
    if (p.kind === 'butterfly') {
      p.x += Math.sin(p.life * 3 + p.phase) * 26 * dt;
      p.y += Math.cos(p.life * 2.2 + p.phase) * 14 * dt;
    }
    if (p.kind === 'firefly') {
      p.vx += range(rng, -14, 14) * dt;
      p.vy += range(rng, -10, 10) * dt;
    }
    if (p.kind === 'smoke') {
      p.size += dt * 5;
      p.vx += 6 * dt; // smoke bends with the wind
    }
  }
  world.particles = world.particles.filter((p) => p.life > 0 && p.y < WORLD.height + 20);
}

/** Floating "+3 Wood" text: rises for a second, then fades. */
function updateFloaters(world, dt) {
  for (const f of world.floaters) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
}

/** Add one floating text above a point. */
export function addFloater(world, x, y, text, color = '#ffe9a8') {
  world.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

/** Overnight regrowth: stumps sprout, bushes refill, mushrooms and herbs return. */
export function regrowOvernight(world) {
  for (const tree of world.trees) {
    if (tree.stump) {
      tree.stump = false;
      tree.hits = 0;
    }
  }
  for (const bush of world.bushes) bush.berries = intRange(world.rng, 2, 4);
  for (const rock of world.rocks) rock.hits = 0;
  for (const m of world.mushrooms) m.taken = false;
  for (const h of world.herbs) h.taken = false;
}

/** A one-line toast above the inventory, shown for a few seconds. */
export function showMessage(world, text, seconds = 3) {
  world.message = text;
  world.messageTimer = seconds;
}

/** The nearest lit campfire to a point, or null. */
export function nearestCampfire(world, x, y, maxDist = 90) {
  let best = null;
  let bestDist = maxDist;
  for (const fire of world.campfires) {
    const d = distance(x, y, fire.x, fire.y);
    if (d < bestDist) {
      best = fire;
      bestDist = d;
    }
  }
  return best;
}

/** The nearest campfire at any distance (for wolf fear and light). */
export function nearestCampfireAny(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const fire of world.campfires) {
    const d = distance(x, y, fire.x, fire.y);
    if (d < bestDist) {
      best = fire;
      bestDist = d;
    }
  }
  return best;
}

/** The nearest shelter to a point, or null. */
export function nearestShelter(world, x, y, maxDist = 90) {
  let best = null;
  let bestDist = maxDist;
  for (const s of world.shelters) {
    const d = distance(x, y, s.x, s.y);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

/** The nearest shelter at any distance (for wolf fear). */
export function nearestShelterAny(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const s of world.shelters) {
    const d = distance(x, y, s.x, s.y);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}
