// LAST EMBER v2 — the forager: movement, health and hunger, the inventory,
// and every verb the player has: chop, pick, mine, eat, cook, build a
// campfire, raise a shelter, sleep the night away, craft a stone axe, light
// a torch, and throw a stone at a wolf.
import { ALPHA, COSTS, HUNGER, ITEMS, PLAYER, WOLF } from './config.js';
import { clamp, distance } from './random.js';
import { addFloater, nearestCampfire, nearestShelter, showMessage } from './world.js';

/** A fresh forager in the middle of the central clearing. */
export function createPlayer() {
  return {
    x: 1200,
    y: 900,
    vx: 0,
    vy: 0,
    facing: 1,
    moving: false,
    walkPhase: 0,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    inv: { wood: 0, stone: 0, berry: 0, mushroom: 0, herb: 0, meat: 0, cooked: 0, torch: 0 },
    selected: 'wood',
    torchLit: false,
    torchFuel: 0,
    hasAxe: false, // a stone axe halves the work: 2 hits to fell, 1 to crack
    actionTimer: 0,
    actionTarget: null,
    actionKind: null, // 'chop' | 'pick' | 'mine' | 'herb' — the swing's look
    moveTarget: null,
    hurtTimer: 0,
    eatTimer: 0, // a brief munch bob after eating
    dead: false,
    daysSurvived: 0,
    wolvesDrivenOff: 0,
    pelts: 0, // alpha pelts: the trophies of the second night on
    stonesThrown: 0,
    sheltersBuilt: 0,
  };
}

/** The closest thing the player can work on, within reach. */
export function nearestInteractable(world, player) {
  const px = player.x;
  const py = player.y;
  let best = null;
  let bestDist = PLAYER.gatherRange;
  const consider = (kind, obj, x, y) => {
    const d = distance(px, py, x, y);
    if (d < bestDist) {
      best = { kind, obj, x, y, dist: d };
      bestDist = d;
    }
  };
  for (const tree of world.trees) if (!tree.stump) consider('tree', tree, tree.x, tree.y);
  for (const bush of world.bushes) if (bush.berries > 0) consider('bush', bush, bush.x, bush.y);
  for (const rock of world.rocks) if (rock.hits < (rock.boulder ? 3 : 2)) consider('rock', rock, rock.x, rock.y);
  for (const m of world.mushrooms) if (!m.taken) consider('mushroom', m, m.x, m.y);
  for (const h of world.herbs) if (!h.taken) consider('herb', h, h.x, h.y);
  for (const fire of world.campfires) consider('campfire', fire, fire.x, fire.y);
  for (const s of world.shelters) consider('shelter', s, s.x, s.y);
  return best;
}

/** The prompt line the HUD shows for the current target, or the idle hint. */
export function interactPrompt(world, player) {
  const target = nearestInteractable(world, player);
  if (target) {
    if (target.kind === 'tree') {
      const hits = player.hasAxe ? 2 : 3;
      return `E — Chop ${treeName(target.obj)}  (${hits} hits → +3 wood)`;
    }
    if (target.kind === 'bush') return 'E — Pick berries  (+2 berries)';
    if (target.kind === 'rock') {
      return target.obj.boulder
        ? 'E — Break boulder  (3 hits → +4 stone)'
        : 'E — Break stone  (2 hits → +2 stone)';
    }
    if (target.kind === 'mushroom') return 'E — Gather mushroom';
    if (target.kind === 'herb') return 'E — Pick healing herbs  (+1 herb)';
    if (target.kind === 'campfire') return 'F — Feed fire (+1 wood)   ·   C — Cook meal';
    if (target.kind === 'shelter') {
      return 'E — Sleep till dawn  (−25 hunger, +20 health)';
    }
  }
  const axeHint = player.hasAxe ? '' : ' · X craft axe';
  const shelterHint = player.sheltersBuilt > 0 ? '' : ' · V shelter';
  return `WASD move · E gather · B campfire${shelterHint}${axeHint} · T torch · Click wolf to throw a stone`;
}

function treeName(tree) {
  if (tree.kind === 'pine') return 'pine';
  if (tree.kind === 'oak') return 'oak';
  if (tree.kind === 'birch') return 'birch';
  if (tree.kind === 'willow') return 'willow';
  return 'dead tree';
}

/** Move the player, drain hunger, heal by the fire or the shelter, run the action. */
export function updatePlayer(world, player, input, dt, events) {
  if (player.dead) return;
  let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  // Click-to-move: with no keys held, walk toward the clicked point.
  if (ix === 0 && iy === 0 && player.moveTarget) {
    const dx = player.moveTarget.x - player.x;
    const dy = player.moveTarget.y - player.y;
    if (Math.hypot(dx, dy) < 10) {
      player.moveTarget = null;
    } else {
      ix = Math.abs(dx) > 8 ? Math.sign(dx) : 0;
      iy = Math.abs(dy) > 8 ? Math.sign(dy) : 0;
    }
  }
  const len = Math.hypot(ix, iy) || 1;
  const speed = PLAYER.speed * (player.hurtTimer > 0 ? 0.6 : 1);
  player.vx = (ix / len) * speed;
  player.vy = (iy / len) * speed;
  player.moving = ix !== 0 || iy !== 0;
  if (player.moving) {
    player.x = clamp(player.x + player.vx * dt, 24, 2400 - 24);
    player.y = clamp(player.y + player.vy * dt, 24, 1800 - 24);
    player.walkPhase += dt * 9;
    if (ix !== 0) player.facing = ix > 0 ? 1 : -1;
  }
  if (player.hurtTimer > 0) player.hurtTimer -= dt;
  if (player.eatTimer > 0) player.eatTimer -= dt;

  // Hunger always falls; starving hurts; a full belly by the fire heals.
  player.hunger = clamp(player.hunger - HUNGER.drainPerSecond * dt, 0, PLAYER.maxHunger);
  if (player.hunger <= 0) {
    player.health -= HUNGER.starveDamagePerSecond * dt;
    events.push({ type: 'starving' });
  }
  const fire = nearestCampfire(world, player.x, player.y, 130);
  if (fire && player.hunger > 70 && player.health < PLAYER.maxHealth) {
    player.health = clamp(player.health + HUNGER.regenPerSecond * dt, 0, PLAYER.maxHealth);
  }
  // A shelter is a roof: resting beside it at night slowly mends the forager.
  const shelter = nearestShelter(world, player.x, player.y, 120);
  if (shelter && world.clock >= 88 && player.health < PLAYER.maxHealth) {
    player.health = clamp(player.health + HUNGER.shelterNightRegen * dt, 0, PLAYER.maxHealth);
  }
  if (player.torchLit) {
    player.torchFuel -= dt;
    if (player.torchFuel <= 0) {
      player.torchLit = false;
      showMessage(world, 'Your torch burns out.', 2);
      events.push({ type: 'torchOut' });
    }
  }
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
    events.push({ type: 'died' });
    return;
  }
  if (player.actionTimer > 0) {
    player.actionTimer = Math.max(0, player.actionTimer - dt);
    if (player.actionTimer <= 0 && player.actionTarget) {
      finishAction(world, player, player.actionTarget, events);
      player.actionTarget = null;
      player.actionKind = null;
    }
  }
}

/** Start gathering the nearest resource (E, or clicking it). */
export function startGather(world, player, events) {
  if (player.actionTimer > 0 || player.dead) return;
  const target = nearestInteractable(world, player);
  if (!target) return;
  startGatherTarget(world, player, target, events);
}

/** Start gathering one specific resource (the autopilot's aimed chop). */
export function startGatherTarget(world, player, target, events) {
  if (player.actionTimer > 0 || player.dead) return;
  if (target.kind === 'campfire') {
    feedOrCook(world, player, events);
    return;
  }
  if (target.kind === 'shelter') {
    sleepInShelter(world, player, events);
    return;
  }
  player.actionTarget = target;
  player.actionKind = target.kind === 'tree' ? 'chop' : target.kind === 'rock' ? 'mine' : target.kind === 'herb' ? 'herb' : 'pick';
  player.actionTimer = target.kind === 'bush' || target.kind === 'mushroom' || target.kind === 'herb' ? 0.25 : 0.45;
  events.push({ type: 'swing', kind: target.kind });
}

/** One gather hit lands: shake the tree, drop chips, count the hit. */
export function finishAction(world, player, target, events) {
  const obj = target.obj;
  if (target.kind === 'tree') {
    obj.hits += 1;
    obj.shake = 0.35;
    events.push({ type: 'chop', x: obj.x, y: obj.y });
    const need = player.hasAxe ? 2 : 3;
    if (obj.hits >= need) {
      obj.stump = true;
      player.inv.wood += 3;
      showMessage(world, '+3 Wood — the pine falls', 2);
      addFloater(world, obj.x, obj.y - 50, '+3 Wood', '#ffe9a8');
      events.push({ type: 'gathered', item: 'wood', amount: 3 });
    }
  } else if (target.kind === 'bush') {
    const n = obj.berries;
    obj.berries = 0;
    player.inv.berry += n;
    showMessage(world, `+${n} Berries`, 2);
    addFloater(world, obj.x, obj.y - 40, `+${n} Berries`, '#ff8fa0');
    events.push({ type: 'gathered', item: 'berry', amount: n });
  } else if (target.kind === 'rock') {
    obj.hits += 1;
    events.push({ type: 'chip', x: obj.x, y: obj.y });
    const need = obj.boulder ? 3 : (player.hasAxe ? 1 : 2);
    if (obj.hits >= need) {
      const gain = obj.boulder ? 4 : 2;
      player.inv.stone += gain;
      showMessage(world, `+${gain} Stone`, 2);
      addFloater(world, obj.x, obj.y - 30, `+${gain} Stone`, '#dfe6f2');
      events.push({ type: 'gathered', item: 'stone', amount: gain });
    }
  } else if (target.kind === 'mushroom') {
    obj.taken = true;
    player.inv.mushroom += 1;
    showMessage(world, '+1 Mushroom', 2);
    addFloater(world, obj.x, obj.y - 30, '+1 Mushroom', '#e8c39a');
    events.push({ type: 'gathered', item: 'mushroom', amount: 1 });
  } else if (target.kind === 'herb') {
    obj.taken = true;
    player.inv.herb += 1;
    showMessage(world, '+1 Herb — heals 15 health when eaten', 2);
    addFloater(world, obj.x, obj.y - 30, '+1 Herb', '#9be26a');
    events.push({ type: 'gathered', item: 'herb', amount: 1 });
  }
}

/** At a campfire: F feeds it wood, C cooks the selected raw food. */
export function feedOrCook(world, player, events) {
  const fire = nearestCampfire(world, player.x, player.y, 90);
  if (!fire) return;
  if (player.inv.wood > 0) {
    player.inv.wood -= 1;
    fire.fuel += COSTS.fireFuelPerWood;
    showMessage(world, 'You feed the fire — it roars higher', 2);
    events.push({ type: 'feedFire' });
    return;
  }
  cookSelected(world, player, events);
}

/** Sleep the night away in a shelter: dawn comes, at a price. */
export function sleepInShelter(world, player, events) {
  const shelter = nearestShelter(world, player.x, player.y, 90);
  if (!shelter) return;
  if (world.clock < 88) {
    showMessage(world, 'Sleep is for the night — the wolves are not out yet', 3);
    return;
  }
  player.hunger = clamp(player.hunger - HUNGER.sleepHungerCost, 0, PLAYER.maxHunger);
  player.health = clamp(player.health + HUNGER.sleepHeal, 0, PLAYER.maxHealth);
  world.clock = 0.5; // the night is skipped: dawn breaks
  world.day += 1;
  player.daysSurvived = world.day - 1;
  showMessage(world, `You slept through the night — Day ${world.day}`, 4);
  events.push({ type: 'slept', day: world.day });
}

/** Cook one raw food into a meal at a campfire. */
export function cookSelected(world, player, events) {
  const fire = nearestCampfire(world, player.x, player.y, 90);
  if (!fire) {
    showMessage(world, 'Cooking needs a campfire — build one with B', 3);
    return;
  }
  const raw = ['meat', 'berry', 'mushroom'].find((id) => player.inv[id] > 0);
  if (!raw) {
    showMessage(world, 'Nothing raw to cook — gather berries, mushrooms or meat', 3);
    return;
  }
  player.inv[raw] -= 1;
  player.inv.cooked += 1;
  const name = raw === 'meat' ? 'Cooked meal' : raw === 'berry' ? 'Roast berries' : 'Roast mushroom';
  showMessage(world, `${name} ready (+45 hunger when eaten)`, 2);
  events.push({ type: 'cooked', from: raw });
}

/** Eat the selected edible, or the best one the player carries. */
export function eatSelected(world, player, events) {
  const edible = {
    berry: HUNGER.berry,
    mushroom: HUNGER.mushroom,
    meat: HUNGER.meat,
    cooked: HUNGER.cookedMeat,
  };
  let id = player.selected;
  if (id === 'herb' && player.inv.herb > 0) {
    player.inv.herb -= 1;
    player.health = clamp(player.health + HUNGER.herbHeal, 0, PLAYER.maxHealth);
    player.eatTimer = 0.5;
    showMessage(world, `Ate herbs (+${HUNGER.herbHeal} health)`, 2);
    addFloater(world, player.x, player.y - 34, `+${HUNGER.herbHeal} health`, '#9be26a');
    events.push({ type: 'ateHerb' });
    return;
  }
  if (!edible[id] || player.inv[id] <= 0) {
    id = ['cooked', 'berry', 'mushroom', 'meat'].find((k) => player.inv[k] > 0);
  }
  if (!id) {
    showMessage(world, 'Nothing to eat — pick berries or gather mushrooms', 3);
    return;
  }
  player.inv[id] -= 1;
  player.hunger = clamp(player.hunger + edible[id], 0, PLAYER.maxHunger);
  player.eatTimer = 0.5;
  showMessage(world, `Ate ${ITEMS.find((i) => i.id === id).name} (+${edible[id]} hunger)`, 2);
  addFloater(world, player.x, player.y - 34, `+${edible[id]} hunger`, '#ffb066');
  events.push({ type: 'ate', item: id });
}

/** Build a campfire at the player's feet from wood and stone. */
export function buildCampfire(world, player, events) {
  if (player.inv.wood < COSTS.campfireWood || player.inv.stone < COSTS.campfireStone) {
    showMessage(world, `Campfire needs ${COSTS.campfireWood} wood + ${COSTS.campfireStone} stone — you have ${player.inv.wood} wood, ${player.inv.stone} stone`, 3);
    return;
  }
  const near = nearestCampfire(world, player.x, player.y, 110);
  if (near) {
    showMessage(world, 'Too close to another fire — step away', 2);
    return;
  }
  player.inv.wood -= COSTS.campfireWood;
  player.inv.stone -= COSTS.campfireStone;
  world.campfires.push({ x: player.x + player.facing * 26, y: player.y + 18, fuel: COSTS.campfireFuel });
  showMessage(world, 'Campfire built — light in the dark, wolves keep their distance', 3);
  events.push({ type: 'builtFire' });
}

/** Raise a lean-to shelter: a roof wolves will not cross, and a bed for the night. */
export function buildShelter(world, player, events) {
  if (player.sheltersBuilt > 0) {
    showMessage(world, 'One shelter is enough — this vale has only one roof to raise', 3);
    return;
  }
  if (player.inv.wood < COSTS.shelterWood || player.inv.stone < COSTS.shelterStone) {
    showMessage(world, `Shelter needs ${COSTS.shelterWood} wood + ${COSTS.shelterStone} stone — you have ${player.inv.wood} wood, ${player.inv.stone} stone`, 3);
    return;
  }
  const near = nearestShelter(world, player.x, player.y, 130);
  if (near) {
    showMessage(world, 'Too close to your shelter — step away', 2);
    return;
  }
  player.inv.wood -= COSTS.shelterWood;
  player.inv.stone -= COSTS.shelterStone;
  world.shelters.push({ x: player.x - player.facing * 30, y: player.y - 6, facing: player.facing });
  player.sheltersBuilt += 1;
  showMessage(world, 'Shelter raised — wolves keep clear, and you can sleep here at night', 3);
  events.push({ type: 'builtShelter' });
}

/** Craft a stone axe from wood and stone: every chop and crack gets faster. */
export function craftAxe(world, player, events) {
  if (player.hasAxe) {
    showMessage(world, 'You already carry a stone axe', 2);
    return;
  }
  if (player.inv.wood < COSTS.axeWood || player.inv.stone < COSTS.axeStone) {
    showMessage(world, `A stone axe needs ${COSTS.axeWood} wood + ${COSTS.axeStone} stone — you have ${player.inv.wood} wood, ${player.inv.stone} stone`, 3);
    return;
  }
  player.inv.wood -= COSTS.axeWood;
  player.inv.stone -= COSTS.axeStone;
  player.hasAxe = true;
  showMessage(world, 'Stone axe crafted — pines fall in 2 hits, stones crack in 1', 3);
  events.push({ type: 'craftedAxe' });
}

/** Craft (or relight) a torch from wood. */
export function craftTorch(world, player, events) {
  if (player.torchLit) {
    player.torchLit = false;
    showMessage(world, 'Torch snuffed out.', 2);
    return;
  }
  if (player.inv.wood < COSTS.torchWood) {
    showMessage(world, `A torch needs ${COSTS.torchWood} wood — you have ${player.inv.wood}`, 3);
    return;
  }
  player.inv.wood -= COSTS.torchWood;
  player.inv.torch += 1;
  player.torchLit = true;
  player.torchFuel = 60;
  showMessage(world, 'Torch lit — 60 seconds of light', 2);
  events.push({ type: 'torchLit' });
}

/** Throw a stone at a wolf the player clicked. Returns true when thrown. */
export function throwStoneAt(world, player, wolves, wx, wy, events) {
  if (player.inv.stone <= 0 || player.dead) return false;
  let best = null;
  let bestDist = 70; // the clicked wolf must sit near the click
  for (const wolf of wolves) {
    if (wolf.dying) continue;
    const dClick = distance(wx, wy, wolf.x, wolf.y);
    const dPlayer = distance(player.x, player.y, wolf.x, wolf.y);
    if (dClick < bestDist && dPlayer <= PLAYER.throwRange) {
      best = wolf;
      bestDist = dClick;
    }
  }
  if (!best) return false;
  player.inv.stone -= 1;
  player.stonesThrown += 1;
  world.projectiles.push({
    x: player.x, y: player.y - 8, tx: best.x, ty: best.y,
    t: 0, dur: 0.28, target: best, hit: false,
  });
  events.push({ type: 'threw' });
  return true;
}

/** Hurt the player: a wolf bite, with knockback, a stagger, and a screen shake. */
export function hurtPlayer(world, player, fromX, fromY, damage, events) {
  if (player.dead || player.hurtTimer > 0.4) return;
  player.health = clamp(player.health - damage, 0, PLAYER.maxHealth);
  player.hurtTimer = 0.7;
  world.shake = 0.45;
  const dx = player.x - fromX;
  const dy = player.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  player.x = clamp(player.x + (dx / len) * 26, 24, 2400 - 24);
  player.y = clamp(player.y + (dy / len) * 26, 24, 1800 - 24);
  showMessage(world, `Bitten! −${damage} health`, 2);
  addFloater(world, player.x, player.y - 36, `−${damage}`, '#ff6b7a');
  events.push({ type: 'bitten', damage });
}

/** How much a wolf is worth when it falls: meat, and a pelt for an alpha. */
export function wolfReward(wolf) {
  if (wolf.alpha) return { meat: ALPHA.meatDrop, pelt: 1 };
  return { meat: WOLF.meatDrop, pelt: 0 };
}
