// LAST EMBER v2 — the screenshot scenes behind ?shot=dawn|shelter|alpha|title.
// Each scene plays the real rules forward from a fresh world with a scripted
// forager (walk, chop, pick, mine, build, cook, light a torch), then freezes
// the frame at the moment the game looks its best. The same seed always gives
// the same frame, and every pixel is the game's own renderer, never a mockup.
import { WORLD_GEN } from './config.js';
import { distance } from './random.js';
import {
  buildCampfire, buildShelter, cookSelected, craftAxe, craftTorch, startGatherTarget,
} from './player.js';
import { spawnWolf } from './wolves.js';

const STEP = 1 / 60;

/** The four shots, in the order they are named in screenshots/. */
export const SHOT_NAMES = ['dawn', 'shelter', 'alpha', 'title'];

/** Drive one staged scene, then leave the state frozen for the screenshot. */
export function stageShot(state, name) {
  const { world, player } = state;
  if (name === 'title') {
    world.clock = 30; // midday behind the title: the valley reads bright
    return;
  }
  if (name === 'dawn') {
    // Craft the stone axe first, pick herbs, then chop a willow on the
    // pond's edge as the sun comes up: golden light, lilies, reeds,
    // butterflies. The willow is the one nearest the pond itself, so the
    // water is in the frame — the nearest willow to the forager is often
    // nowhere near it.
    gatherResource(state, 'tree');
    gatherResource(state, 'rock');
    craftAxe(world, player, []);
    gatherResource(state, 'herb');
    const willow = nearestPondWillow(world);
    if (willow) {
      walkTo(state, willow.x, willow.y, 62);
      // Stand south of the trunk, facing it: the forager reads in front of
      // the willow instead of hiding behind it.
      player.x = willow.x - 34;
      player.y = willow.y + 30;
      player.facing = 1;
      // Golden dawn, not midday: clock 5 is inside the dawn phase, with the
      // warm wash still on the light.
      world.clock = 5;
      startGatherTarget(world, player, { kind: 'tree', obj: willow, x: willow.x, y: willow.y, dist: 0 }, []);
      // Freeze mid-swing: at the full timer the axe has only just risen.
      stepWorld(state, 0.22);
    }
    world.floaters.length = 0;
    return;
  }
  if (name === 'shelter') {
    // Gather EVERYTHING first, then raise the shelter and a campfire beside
    // it from the same spot, so both are in the frame: the shelter lands
    // 30 px behind the forager, the fire 26 px in front. Then pick berries,
    // walk back to the fire, and cook — dusk, warm orange grade, smoke over
    // the fire, long shadows.
    gatherResource(state, 'tree');
    gatherResource(state, 'tree');
    gatherResource(state, 'tree');
    gatherResource(state, 'rock');
    gatherResource(state, 'rock');
    gatherResource(state, 'tree');
    gatherResource(state, 'tree');
    gatherResource(state, 'rock');
    gatherResource(state, 'rock');
    buildShelter(world, player, []);
    buildCampfire(world, player, []);
    gatherResource(state, 'bush');
    // Walk back to the fire to cook: the bush is too far from the flames
    // for the campfire to count, and the shot reads better beside the fire.
    const fire = world.campfires[0];
    if (fire) {
      walkTo(state, fire.x, fire.y, 40);
      cookSelected(world, player, []);
    }
    world.clock = 78;
    world.floaters.length = 0;
    return;
  }
  if (name === 'alpha') {
    // Night two: a campfire, a lit torch, and the alpha circling with two
    // wolves under the stars, fireflies in the dark.
    world.day = 2;
    gatherResource(state, 'tree');
    gatherResource(state, 'tree');
    gatherResource(state, 'tree');
    gatherResource(state, 'rock');
    gatherResource(state, 'rock');
    buildCampfire(world, player, []);
    craftTorch(world, player, []);
    world.clock = 100;
    const alpha = spawnWolf(world, player, 0, true);
    alpha.x = player.x + 180;
    alpha.y = player.y - 95;
    alpha.facing = -1;
    alpha.howlTimer = 0.8; // head thrown back, mid-howl
    state.wolves.push(alpha);
    for (let i = 0; i < 2; i += 1) {
      const wolf = spawnWolf(world, player, i + 1);
      const angle = (i / 2) * Math.PI + 2.2;
      wolf.x = player.x + Math.cos(angle) * 200;
      wolf.y = player.y + Math.sin(angle) * 160;
      wolf.facing = wolf.x < player.x ? 1 : -1;
      state.wolves.push(wolf);
    }
    // Close enough to the fire to read in its light, not lost in the dark.
    world.floaters.length = 0;
    return;
  }
}

/** Walk to the nearest resource of a kind and work it until it is spent. */
export function gatherResource(state, kind) {
  const { world, player } = state;
  for (let tries = 0; tries < 20; tries += 1) {
    const target = nearestOfKind(world, player, kind);
    if (!target) return;
    if (distance(player.x, player.y, target.x, target.y) > 62) {
      walkTo(state, target.x, target.y, 62);
    }
    // Aimed, not nearest: a tree beside the rock must not eat the swing.
    startGatherTarget(world, player, { kind, obj: target, x: target.x, y: target.y, dist: 0 }, []);
    stepWorld(state, 0.6);
    if (spent(state, target, kind)) return;
  }
}

/** Walk toward a point until close, stepping the real update loop. */
export function walkTo(state, x, y, arriveDist) {
  const { player } = state;
  for (let i = 0; i < 60 * 30; i += 1) {
    if (distance(player.x, player.y, x, y) <= arriveDist) break;
    const dx = x - player.x;
    const dy = y - player.y;
    state.input.left = dx < -8;
    state.input.right = dx > 8;
    state.input.up = dy < -8;
    state.input.down = dy > 8;
    stepWorld(state, STEP);
  }
  // Stop dead: stale direction flags would keep the forager drifting.
  state.input.left = false;
  state.input.right = false;
  state.input.up = false;
  state.input.down = false;
}

/** Advance the world and the player by dt with the current scripted input. */
export function stepWorld(state, dt) {
  state.update(dt, true);
}

/** The willow closest to the pond's centre — the one whose chop shows water.
 * A willow with a pine crowding it is skipped: the prompt would name the
 * pine and the chop would read as the wrong tree. */
function nearestPondWillow(world) {
  const p = WORLD_GEN.pond;
  let best = null;
  let bestDist = Infinity;
  let fallback = null;
  let fallbackDist = Infinity;
  for (const t of world.trees) {
    if (t.kind !== 'willow' || t.stump) continue;
    const d = distance(p.x, p.y, t.x, t.y);
    if (d < fallbackDist) {
      fallback = t;
      fallbackDist = d;
    }
    let pineNear = Infinity;
    for (const o of world.trees) {
      if (o.kind !== 'pine' || o.stump) continue;
      const pd = distance(t.x, t.y, o.x, o.y);
      if (pd < pineNear) pineNear = pd;
    }
    if (pineNear > 100 && d < bestDist) {
      best = t;
      bestDist = d;
    }
  }
  return best || fallback;
}

function nearestOfKind(world, player, kind) {
  let best = null;
  let bestDist = Infinity;
  const consider = (obj, x, y, ok) => {
    if (!ok) return;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      best = obj;
      bestDist = d;
    }
  };
  if (kind === 'tree') for (const t of world.trees) consider(t, t.x, t.y, !t.stump);
  if (kind === 'bush') for (const b of world.bushes) consider(b, b.x, b.y, b.berries > 0);
  if (kind === 'rock') for (const r of world.rocks) consider(r, r.x, r.y, r.hits < (r.boulder ? 3 : (player.hasAxe ? 1 : 2)));
  if (kind === 'mushroom') for (const m of world.mushrooms) consider(m, m.x, m.y, !m.taken);
  if (kind === 'herb') for (const h of world.herbs) consider(h, h.x, h.y, !h.taken);
  return best;
}

function spent(state, obj, kind) {
  if (kind === 'tree') return obj.stump;
  if (kind === 'bush') return obj.berries === 0;
  if (kind === 'rock') return obj.hits >= (obj.boulder ? 3 : (state.player.hasAxe ? 1 : 2));
  if (kind === 'herb') return obj.taken;
  return obj.taken;
}
