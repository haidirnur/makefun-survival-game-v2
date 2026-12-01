// LAST EMBER v2 — the wolves: grey shapes that hunt by night. They spawn at
// the map's edge after dark, stalk the forager, bite, and shy away from
// campfire light and shelter roofs. A thrown stone drives one off; three
// stones kill it, and it leaves meat. From the second night on, an alpha
// hunts with the pack: bigger, darker, red-eyed, six stones to kill.
import { ALPHA, WOLF } from './config.js';
import { clamp, distance, range } from './random.js';
import { nearestCampfireAny, nearestShelterAny } from './world.js';
import { hurtPlayer, wolfReward } from './player.js';

/** A fresh wolf at the map's edge, already padding toward the player. */
export function spawnWolf(world, player, index, alpha = false) {
  const edge = index % 4;
  const m = 60;
  let x;
  let y;
  if (edge === 0) { x = range(world.rng, 0, 2400); y = m; }
  else if (edge === 1) { x = range(world.rng, 0, 2400); y = 1800 - m; }
  else if (edge === 2) { x = m; y = range(world.rng, 0, 1800); }
  else { x = 2400 - m; y = range(world.rng, 0, 1800); }
  const cfg = alpha ? ALPHA : WOLF;
  return {
    x, y,
    alpha,
    hp: cfg.hp,
    maxHp: cfg.hp,
    speed: cfg.speed * range(world.rng, 0.9, 1.15),
    facing: player.x >= x ? 1 : -1, // faces the forager at spawn
    state: 'stalk',
    biteTimer: 0,
    howled: false,
    howlTimer: 0, // the first seconds of the night: head up, howling
    lungeTimer: 0, // a quick forward hop as the bite lands
    walkPhase: range(world.rng, 0, 6),
    fleeTimer: 0,
    dying: 0, // counts down from 0.6 once killed: the wolf sinks and fades
  };
}

/** How many ordinary wolves the night should hold: more each day, at most five. */
export function wolvesForNight(day) {
  return Math.min(2 + Math.floor(day / 2), 5);
}

/** True once the alpha joins the hunt: from the second night on. */
export function alphaTonight(day) {
  return day >= 2;
}

/** Move every wolf: stalk, chase, bite, or flee a campfire or a shelter. */
export function updateWolves(world, player, wolves, dt, events) {
  const fire = nearestCampfireAny(world, player.x, player.y);
  const shelter = nearestShelterAny(world, player.x, player.y);
  for (const wolf of wolves) {
    if (wolf.dying > 0) {
      wolf.dying -= dt;
      continue;
    }
    wolf.walkPhase += dt * 8;
    if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
    if (wolf.howlTimer > 0) wolf.howlTimer -= dt;
    if (wolf.lungeTimer > 0) wolf.lungeTimer -= dt;
    if (wolf.fleeTimer > 0) wolf.fleeTimer -= dt;
    const dPlayer = distance(wolf.x, wolf.y, player.x, player.y);
    const dFire = fire ? distance(wolf.x, wolf.y, fire.x, fire.y) : Infinity;
    const dShelter = shelter ? distance(wolf.x, wolf.y, shelter.x, shelter.y) : Infinity;
    const cfg = wolf.alpha ? ALPHA : WOLF;

    if (!wolf.howled && wolf.state === 'stalk' && dPlayer < 700) {
      // First sight of the forager: the wolf throws its head back and howls.
      wolf.howled = true;
      wolf.howlTimer = 1.1;
      events.push({ type: 'howlOne' });
    }

    if (wolf.fleeTimer > 0 || dFire < WOLF.fireFleeRange || dShelter < WOLF.shelterFleeRange) {
      // A wolf will not cross firelight or a shelter roof: it backs off and
      // circles. With neither near, a stung wolf still backs off from the player.
      if (wolf.fleeTimer <= 0) wolf.fleeTimer = 1.2;
      wolf.state = 'flee';
      if (fire && dFire < dShelter) moveAway(wolf, fire.x, fire.y, dt);
      else if (shelter && dShelter <= dFire) moveAway(wolf, shelter.x, shelter.y, dt);
      else moveAway(wolf, player.x, player.y, dt);
    } else if (dPlayer < cfg.chaseRange && !player.dead) {
      if (wolf.state !== 'chase') events.push({ type: 'growl' });
      wolf.state = 'chase';
      moveToward(wolf, player.x, player.y, dt);
      if (dPlayer < cfg.biteRange && wolf.biteTimer <= 0) {
        wolf.biteTimer = cfg.biteCooldown;
        wolf.lungeTimer = 0.28;
        hurtPlayer(world, player, wolf.x, wolf.y, cfg.biteDamage, events);
      }
    } else {
      wolf.state = 'stalk';
      moveToward(wolf, player.x, player.y, dt * 0.45);
    }
    wolf.x = clamp(wolf.x, 20, 2380);
    wolf.y = clamp(wolf.y, 20, 1780);
    // Face where the wolf is headed: toward the forager, away when fleeing.
    wolf.facing = wolf.state === 'flee'
      ? (wolf.x >= player.x ? 1 : -1)
      : (player.x >= wolf.x ? 1 : -1);
  }
  // Stones in flight: a hit costs the wolf one health.
  for (const shot of world.projectiles) {
    shot.t += dt;
    const k = Math.min(shot.t / shot.dur, 1);
    shot.x = shot.x + (shot.tx - shot.x) * k * 0.6;
    shot.y = shot.y + (shot.ty - shot.y) * k * 0.6;
    if (!shot.hit && shot.t >= shot.dur) {
      shot.hit = true;
      if (shot.target && shot.target.hp > 0 && !shot.target.dying) {
        shot.target.hp -= 1;
        shot.target.fleeTimer = 0.9;
        events.push({ type: 'stoneHit', x: shot.target.x, y: shot.target.y });
        if (shot.target.hp <= 0) {
          shot.target.dying = 0.6;
          events.push({ type: 'wolfDown', wolf: shot.target });
        }
      }
    }
  }
  world.projectiles = world.projectiles.filter((s) => s.t < s.dur + 0.1);
  // The fallen sink away; their meat and pelts go to the forager.
  for (let i = wolves.length - 1; i >= 0; i -= 1) {
    const wolf = wolves[i];
    if (wolf.hp <= 0 && wolf.dying <= 0) {
      const dead = wolves.splice(i, 1)[0];
      const reward = wolfReward(dead);
      player.inv.meat += reward.meat;
      player.pelts += reward.pelt;
      player.wolvesDrivenOff += 1;
      events.push({ type: 'meat', amount: reward.meat, pelt: reward.pelt, x: dead.x, y: dead.y });
    }
  }
}

/** At dawn the pack melts back into the treeline. */
export function wolvesLeaveAtDawn(wolves) {
  wolves.length = 0;
}

function moveToward(wolf, tx, ty, dt) {
  const dx = tx - wolf.x;
  const dy = ty - wolf.y;
  const len = Math.hypot(dx, dy) || 1;
  wolf.x += (dx / len) * wolf.speed * dt;
  wolf.y += (dy / len) * wolf.speed * dt;
}

function moveAway(wolf, fx, fy, dt) {
  const dx = wolf.x - fx;
  const dy = wolf.y - fy;
  const len = Math.hypot(dx, dy) || 1;
  wolf.x += (dx / len) * wolf.speed * 1.15 * dt;
  wolf.y += (dy / len) * wolf.speed * 1.15 * dt;
}
