// LAST EMBER v2 — everything the eye sees, drawn on one canvas with code
// alone: the valley, its pond with lilies and fish, willows and dead trees,
// the forager with a stone axe, the wolves and their red-eyed alpha, a
// lean-to shelter, campfire light, the day-night dark with stars, the
// weather, and the HUD in the same painted style. No images are loaded
// anywhere; every pixel here is a canvas path.
import { ITEMS, VIEW, WORLD } from './config.js';
import { clamp, distance } from './random.js';
import { daylightAt, isNight, nearestCampfire, nearestShelter, phaseName } from './world.js';
import { interactPrompt, nearestInteractable } from './player.js';

const GRASS_BASE = '#79a854';
const GRASS_DARK = '#6b9a4a';
const GRASS_LIGHT = '#8ab863';
const DIRT = '#a98a5f';
const DIRT_DARK = '#96794f';

let lightCanvas = null;

/** Camera: follows the player, clamped to the valley's edges, with a shake. */
export function cameraFor(player, shake = 0, time = 0) {
  const cam = {
    x: clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
    y: clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
  };
  if (shake > 0) {
    // Deterministic per frame: the shake reads as a rattle, never as noise.
    cam.x += Math.sin(time * 53) * 7 * shake;
    cam.y += Math.cos(time * 47) * 7 * shake;
  }
  return cam;
}

/** Draw one frame of the live game: world, light, weather, then the HUD. */
export function drawGame(ctx, state, time) {
  const { world, player, wolves } = state;
  const cam = cameraFor(player, world.shake, time);
  drawGround(ctx, world, cam, time);
  drawPond(ctx, world, cam, time);
  drawDecor(ctx, world, cam, time);
  drawEntities(ctx, state, cam, time);
  drawParticles(ctx, world, cam, time);
  drawLighting(ctx, state, cam, time);
  drawStars(ctx, world, time);
  drawWeather(ctx, world, cam);
  drawCloudShadows(ctx, world, cam);
  drawHUD(ctx, state, time);
  drawVignette(ctx, state);
}

/** The grass: a base with darker and lighter patches, dirt clearings, paths. */
export function drawGround(ctx, world, cam, time) {
  ctx.fillStyle = GRASS_BASE;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (let i = 0; i < world.patches.length; i += 1) {
    const p = world.patches[i];
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, Math.PI * 2);
    ctx.fill();
  }
  // Worn dirt in the central clearing and paths to the pond and the far clearing.
  ctx.fillStyle = DIRT;
  ctx.beginPath();
  ctx.ellipse(1200, 900, 200, 150, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = DIRT_DARK;
  ctx.beginPath();
  ctx.ellipse(1200, 900, 150, 105, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DIRT;
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1200, 900);
  ctx.quadraticCurveTo(1500, 700, 1780, 520);
  ctx.stroke();
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(1200, 900);
  ctx.quadraticCurveTo(800, 700, 480, 480);
  ctx.stroke();
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(1200, 900);
  ctx.quadraticCurveTo(1650, 1150, 1980, 1320);
  ctx.stroke();
  // Pebbles and twigs: small dressing that breaks up flat grass.
  for (const pb of world.pebbles) {
    if (!onScreen(pb.x, pb.y, cam)) continue;
    ctx.save();
    ctx.translate(pb.x, pb.y);
    ctx.rotate(pb.rot);
    if (pb.kind === 'pebble') {
      ctx.fillStyle = '#9a9aa2';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5 * pb.size, 3.5 * pb.size, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#6e4f2a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7 * pb.size, 0);
      ctx.lineTo(7 * pb.size, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  void time;
}

/** The pond: blue water, lilies and reeds, fish shadows, moving ripples. */
export function drawPond(ctx, world, cam, time) {
  const p = { x: 1780, y: 420, rx: 230, ry: 130 };
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  if (sx < -320 || sx > VIEW.width + 320 || sy < -220 || sy > VIEW.height + 220) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#d9c48f';
  ctx.beginPath();
  ctx.ellipse(0, 0, p.rx + 14, p.ry + 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5fa8c9';
  ctx.beginPath();
  ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#79bcd6';
  ctx.beginPath();
  ctx.ellipse(-30, -18, p.rx * 0.7, p.ry * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  // Fish shadows glide under the water on slow ellipses.
  for (const fish of world.fish) {
    const fx = Math.cos(fish.a + time * fish.speed) * fish.rx;
    const fy = Math.sin(fish.a + time * fish.speed) * fish.ry;
    ctx.fillStyle = 'rgba(30,60,90,0.35)';
    ctx.beginPath();
    ctx.ellipse(fx, fy, fish.size, fish.size * 0.45, Math.sin(time * 0.4 + fish.a), 0, Math.PI * 2);
    ctx.fill();
  }
  // Lily pads with the odd bloom.
  for (const lily of world.lilies) {
    const lx = lily.x - p.x;
    const ly = lily.y - p.y;
    ctx.fillStyle = '#3f7a3a';
    ctx.beginPath();
    ctx.ellipse(lx, ly, lily.size, lily.size * 0.7, lily.phase, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4d8a42';
    ctx.beginPath();
    ctx.ellipse(lx - 3, ly - 2, lily.size * 0.6, lily.size * 0.4, lily.phase, 0, Math.PI * 2);
    ctx.fill();
    if (lily.bloom) {
      ctx.fillStyle = '#f2e8f2';
      ctx.beginPath();
      ctx.arc(lx, ly - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d96a8b';
      ctx.beginPath();
      ctx.arc(lx, ly - 3, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Reeds at the rim, swaying.
  for (const reed of world.reeds) {
    const rx = reed.x - p.x;
    const ry = reed.y - p.y;
    const sway = Math.sin(time * 1.1 + reed.phase) * 3;
    ctx.strokeStyle = '#4d7a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + sway, ry - reed.tall);
    ctx.stroke();
    ctx.fillStyle = '#6e4f2a';
    ctx.beginPath();
    ctx.ellipse(rx + sway, ry - reed.tall - 3, 2.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shimmer lines and slow ripple rings.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const yy = -40 + i * 38 + Math.sin(time * 0.9 + i * 2) * 4;
    ctx.beginPath();
    ctx.ellipse(-20 + i * 30, yy, 46 - i * 8, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 2; i += 1) {
    const phase = (time * 0.25 + i * 0.5) % 1;
    ctx.beginPath();
    ctx.ellipse(60 - i * 120, 30 + i * 20, 12 + phase * 46, 6 + phase * 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Flowers, grass, rocks, bushes, mushrooms, herbs (trees come later, y-sorted). */
export function drawDecor(ctx, world, cam, time) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const f of world.flowers) {
    if (!onScreen(f.x, f.y, cam)) continue;
    const sway = Math.sin(time * 1.4 + f.phase) * 2;
    const stem = f.tall ? 13 : 9;
    ctx.strokeStyle = '#4e7d33';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x + sway, f.y - stem);
    ctx.stroke();
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x + sway, f.y - stem - 2, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5d8a3e';
  ctx.lineWidth = 2;
  for (const g of world.grass) {
    if (!onScreen(g.x, g.y, cam)) continue;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x + g.lean, g.y - g.tall);
    ctx.stroke();
  }
  for (const rock of world.rocks) {
    if (!onScreen(rock.x, rock.y, cam)) continue;
    const s = rock.size;
    ctx.fillStyle = rock.shade > 0.5 ? '#8d8d94' : '#7a7a82';
    ctx.beginPath();
    ctx.moveTo(rock.x - 16 * s, rock.y + 8 * s);
    ctx.lineTo(rock.x - 8 * s, rock.y - 10 * s);
    ctx.lineTo(rock.x + 10 * s, rock.y - 12 * s);
    ctx.lineTo(rock.x + 18 * s, rock.y + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(rock.x - 8 * s, rock.y - 10 * s);
    ctx.lineTo(rock.x + 10 * s, rock.y - 12 * s);
    ctx.lineTo(rock.x + 4 * s, rock.y - 2 * s);
    ctx.closePath();
    ctx.fill();
    if (rock.boulder) {
      // A boulder wears a mossy cap.
      ctx.fillStyle = '#5d8a3e';
      ctx.beginPath();
      ctx.ellipse(rock.x, rock.y - 10 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const need = rock.boulder ? 3 : 2;
    if (rock.hits > 0 && rock.hits < need) {
      ctx.strokeStyle = '#5c5c62';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rock.x - 4 * s, rock.y - 8 * s);
      ctx.lineTo(rock.x + 2 * s, rock.y + 2 * s);
      ctx.stroke();
    }
  }
  for (const bush of world.bushes) {
    if (!onScreen(bush.x, bush.y, cam)) continue;
    const s = bush.size;
    ctx.fillStyle = '#3f7031';
    ctx.beginPath();
    ctx.arc(bush.x - 10 * s, bush.y - 4, 13 * s, 0, Math.PI * 2);
    ctx.arc(bush.x + 10 * s, bush.y - 4, 13 * s, 0, Math.PI * 2);
    ctx.arc(bush.x, bush.y - 12, 15 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4d8440';
    ctx.beginPath();
    ctx.arc(bush.x - 4, bush.y - 12, 9 * s, 0, Math.PI * 2);
    ctx.fill();
    if (bush.berries > 0) {
      ctx.fillStyle = '#d23b4e';
      for (let i = 0; i < bush.berries; i += 1) {
        const bx = bush.x - 12 + i * 9;
        const by = bush.y - 8 - (i % 2) * 7;
        ctx.beginPath();
        ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6b7a';
        ctx.beginPath();
        ctx.arc(bx - 1, by - 1, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d23b4e';
      }
    }
  }
  for (const m of world.mushrooms) {
    if (m.taken || !onScreen(m.x, m.y, cam)) continue;
    const s = m.size;
    ctx.fillStyle = '#e8e0c8';
    ctx.fillRect(m.x - 2 * s, m.y - 8 * s, 4 * s, 8 * s);
    ctx.fillStyle = m.glow ? '#4f7fd9' : '#c94f3d';
    ctx.beginPath();
    ctx.arc(m.x, m.y - 8 * s, 7 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f2e8d5';
    ctx.beginPath();
    ctx.arc(m.x - 3 * s, m.y - 11 * s, 1.4, 0, Math.PI * 2);
    ctx.arc(m.x + 2 * s, m.y - 13 * s, 1.2, 0, Math.PI * 2);
    ctx.fill();
    if (m.glow) {
      // Glowshrooms breathe blue light after dark.
      const night = 1 - daylightAt(world.clock);
      if (night > 0.4) {
        ctx.fillStyle = `rgba(90,140,255,${0.25 * night * (0.7 + 0.3 * Math.sin(time * 2 + m.x))})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y - 8 * s, 14 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  for (const h of world.herbs) {
    if (h.taken || !onScreen(h.x, h.y, cam)) continue;
    const s = h.size;
    const sway = Math.sin(time * 1.6 + h.phase) * 2;
    ctx.strokeStyle = '#3f7a3a';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(h.x + i * 4 * s, h.y);
      ctx.lineTo(h.x + i * 4 * s + sway, h.y - 12 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#7fc95a';
    ctx.beginPath();
    ctx.ellipse(h.x, h.y - 13 * s, 5 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9be26a';
    ctx.beginPath();
    ctx.arc(h.x, h.y - 14 * s, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Trees, shelters, campfires, the player and the wolves, in depth order. */
export function drawEntities(ctx, state, cam, time) {
  const { world, player, wolves } = state;
  const drawables = [];
  for (const tree of world.trees) drawables.push({ y: tree.y, draw: () => drawTree(ctx, tree, cam, time) });
  for (const shelter of world.shelters) drawables.push({ y: shelter.y, draw: () => drawShelter(ctx, shelter, cam, time) });
  for (const fire of world.campfires) drawables.push({ y: fire.y, draw: () => drawCampfire(ctx, fire, cam, time) });
  drawables.push({ y: player.y, draw: () => drawPlayer(ctx, player, cam, time) });
  for (const wolf of wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, wolf, cam, time) });
  drawables.sort((a, b) => a.y - b.y);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const d of drawables) d.draw();
  // Stone projectiles fly above the trees.
  for (const shot of world.projectiles) {
    const k = Math.min(shot.t / shot.dur, 1);
    const x = shot.x + (shot.tx - shot.x) * k;
    const y = shot.y + (shot.ty - shot.y) * k - Math.sin(k * Math.PI) * 34;
    ctx.fillStyle = '#6e6e76';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floating "+3 Wood" text rises and fades above the action.
  for (const f of world.floaters) {
    const a = clamp(f.life / f.maxLife, 0, 1);
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(12,16,10,${a * 0.7})`;
    ctx.fillText(f.text, f.x + 1, f.y + 1);
    ctx.fillStyle = f.color;
    ctx.globalAlpha = a;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** One tree: pine, oak, birch, willow or dead, swaying in the wind. */
export function drawTree(ctx, tree, cam, time) {
  const x = tree.x;
  const y = tree.y;
  const s = tree.size;
  const shake = tree.shake > 0 ? Math.sin(time * 40) * 4 * tree.shake : 0;
  const sway = Math.sin(time * 0.8 + tree.sway) * 2.5 * s + shake;
  if (tree.stump) {
    ctx.fillStyle = '#8a6a44';
    ctx.beginPath();
    ctx.ellipse(x, y, 12 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.ellipse(x, y, 8 * s, 4.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#6e4f2a';
  ctx.fillRect(x - 4 * s, y - 16 * s, 8 * s, 18 * s);
  if (tree.kind === 'pine') {
    const greens = ['#2e6b34', '#357a3b', '#2a5f2e'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = greens[i];
      const w = (34 - i * 8) * s;
      const top = y - (66 - i * 20) * s;
      const base = y - (26 - i * 18) * s;
      ctx.beginPath();
      ctx.moveTo(x + sway * (i + 1) * 0.3 - w / 2, base);
      ctx.lineTo(x + sway * (i + 1) * 0.3, top);
      ctx.lineTo(x + sway * (i + 1) * 0.3 + w / 2, base);
      ctx.closePath();
      ctx.fill();
    }
  } else if (tree.kind === 'oak') {
    ctx.fillStyle = '#3c7a35';
    ctx.beginPath();
    ctx.arc(x - 14 * s + sway, y - 34 * s, 17 * s, 0, Math.PI * 2);
    ctx.arc(x + 14 * s + sway, y - 34 * s, 17 * s, 0, Math.PI * 2);
    ctx.arc(x + sway, y - 48 * s, 20 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c8a42';
    ctx.beginPath();
    ctx.arc(x - 6 * s + sway, y - 40 * s, 12 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (tree.kind === 'willow') {
    // Drooping branches over the water's edge.
    ctx.fillStyle = '#5d8a4a';
    ctx.beginPath();
    ctx.arc(x + sway, y - 44 * s, 22 * s, 0, Math.PI * 2);
    ctx.arc(x - 16 * s + sway, y - 30 * s, 13 * s, 0, Math.PI * 2);
    ctx.arc(x + 16 * s + sway, y - 30 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b9a52';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 9 * s + sway, y - 48 * s);
      ctx.quadraticCurveTo(x + i * 11 * s + sway, y - 24 * s, x + i * 8 * s + sway * 1.4, y - 6 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#7fb069';
    ctx.beginPath();
    ctx.arc(x + sway, y - 52 * s, 12 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (tree.kind === 'dead') {
    // Bare grey branches: the vale's spooky silhouette after dark.
    ctx.strokeStyle = '#5c5648';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 14 * s);
    ctx.lineTo(x + sway * 0.4, y - 52 * s);
    ctx.moveTo(x, y - 30 * s);
    ctx.lineTo(x - 14 * s + sway, y - 48 * s);
    ctx.moveTo(x, y - 34 * s);
    ctx.lineTo(x + 13 * s + sway, y - 50 * s);
    ctx.moveTo(x, y - 42 * s);
    ctx.lineTo(x - 7 * s + sway, y - 58 * s);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#e8e2d0';
    ctx.fillRect(x - 3.5 * s, y - 52 * s, 7 * s, 54 * s);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(x - 3.5 * s, y - 40 * s, 7 * s, 2);
    ctx.fillRect(x - 3.5 * s, y - 26 * s, 7 * s, 2);
    ctx.fillStyle = '#7fb069';
    ctx.beginPath();
    ctx.arc(x + sway, y - 58 * s, 15 * s, 0, Math.PI * 2);
    ctx.arc(x - 10 * s + sway, y - 48 * s, 10 * s, 0, Math.PI * 2);
    ctx.arc(x + 10 * s + sway, y - 48 * s, 10 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fresh chop marks while the player works a tree.
  if (tree.hits > 0) {
    ctx.fillStyle = '#e8d8b0';
    for (let i = 0; i < tree.hits; i += 1) {
      ctx.fillRect(x - 6 * s + i * 4, y - 12 * s, 3, 6);
    }
  }
}

/** A lean-to shelter: crossed logs, a leaf roof, a bedroll inside. */
export function drawShelter(ctx, shelter, cam, time) {
  const x = shelter.x;
  const y = shelter.y;
  const dir = shelter.facing || 1;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 10, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Crossed log frame.
  ctx.strokeStyle = '#5d3d1e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 8);
  ctx.lineTo(x - 8, y - 30);
  ctx.moveTo(x + 22, y + 8);
  ctx.lineTo(x + 8, y - 30);
  ctx.moveTo(x - 24, y - 6);
  ctx.lineTo(x + 24, y - 6);
  ctx.stroke();
  // Leaf roof, layered.
  ctx.fillStyle = '#3f7a3a';
  ctx.beginPath();
  ctx.moveTo(x - 30, y - 12);
  ctx.quadraticCurveTo(x, y - 44, x + 30, y - 12);
  ctx.quadraticCurveTo(x, y - 22, x - 30, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4d8a42';
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 16);
  ctx.quadraticCurveTo(x, y - 40, x + 22, y - 16);
  ctx.quadraticCurveTo(x, y - 24, x - 22, y - 16);
  ctx.closePath();
  ctx.fill();
  // Bedroll under the roof.
  ctx.fillStyle = '#8a6a44';
  ctx.beginPath();
  ctx.ellipse(x + dir * 4, y + 4, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c94f3d';
  ctx.beginPath();
  ctx.ellipse(x + dir * 4, y + 2, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  void time;
}

/** A campfire: stones, logs, and a three-layer flame that never sits still. */
export function drawCampfire(ctx, fire, cam, time) {
  const x = fire.x;
  const y = fire.y;
  const flick = Math.sin(time * 11) * 0.5 + Math.sin(time * 23 + 1) * 0.3;
  const flick2 = Math.sin(time * 17 + 2) * 0.5 + Math.sin(time * 29) * 0.3;
  ctx.fillStyle = '#7a7a82';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 9, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5d3d1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 2);
  ctx.lineTo(x + 10, y - 2);
  ctx.moveTo(x + 10, y + 2);
  ctx.lineTo(x - 10, y - 2);
  ctx.stroke();
  // Outer flame, middle flame, bright core: three layers, each flickering.
  const h = 26 + flick * 3;
  ctx.fillStyle = '#e8862e';
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.quadraticCurveTo(x - 4, y - h, x, y - h - 6);
  ctx.quadraticCurveTo(x + 4, y - h, x + 10, y);
  ctx.closePath();
  ctx.fill();
  const h2 = 19 + flick2 * 2.5;
  ctx.fillStyle = '#f7a832';
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.quadraticCurveTo(x - 3, y - h2, x, y - h2 - 4);
  ctx.quadraticCurveTo(x + 3, y - h2, x + 7, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f7c948';
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.quadraticCurveTo(x - 2, y - h * 0.55, x, y - h * 0.6);
  ctx.quadraticCurveTo(x + 2, y - h * 0.55, x + 6, y);
  ctx.closePath();
  ctx.fill();
  // Fuel: the fire burns low when its fuel runs out.
  const fuelFrac = Math.min(fire.fuel / 150, 1);
  if (fuelFrac < 0.35) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.4, 12, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The forager: a hooded walker with a satchel, mid-stride when moving. */
export function drawPlayer(ctx, player, cam, time) {
  const x = player.x;
  const y = player.y;
  const eatBob = player.eatTimer > 0 ? Math.sin(player.eatTimer * 18) * 1.5 : 0;
  const bob = (player.moving ? Math.sin(player.walkPhase) * 2 : 0) + eatBob;
  const blink = player.hurtTimer > 0 && Math.floor(time * 14) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs: a four-beat walk cycle, planted when standing still.
  const step = player.moving ? Math.sin(player.walkPhase) * 5 : 0;
  const step2 = player.moving ? Math.sin(player.walkPhase + Math.PI / 2) * 2 : 0;
  ctx.strokeStyle = '#4a3524';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 2);
  ctx.lineTo(x - 4 + step, y + 12 - Math.abs(step2));
  ctx.moveTo(x + 4, y + 2);
  ctx.lineTo(x + 4 - step, y + 12 - Math.abs(step2));
  ctx.stroke();
  // Cloak, swaying with the stride.
  const sway = player.moving ? Math.sin(player.walkPhase) * 1.5 : Math.sin(time * 1.2) * 0.6;
  ctx.fillStyle = '#7a5c3e';
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 4);
  ctx.quadraticCurveTo(x - 12 + sway, y - 12 + bob, x, y - 14 + bob);
  ctx.quadraticCurveTo(x + 12 + sway, y - 12 + bob, x + 10, y + 4);
  ctx.closePath();
  ctx.fill();
  // Belt + satchel.
  ctx.fillStyle = '#3d2b1a';
  ctx.fillRect(x - 10, y - 2, 20, 3);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(x + (player.facing > 0 ? 6 : -13), y - 4, 7, 9);
  // A stone axe on the belt once crafted.
  if (player.hasAxe) {
    ctx.strokeStyle = '#6e4f2a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + (player.facing > 0 ? -8 : 8), y - 2);
    ctx.lineTo(x + (player.facing > 0 ? -11 : 11), y + 6);
    ctx.stroke();
    ctx.fillStyle = '#8d8d94';
    ctx.beginPath();
    ctx.arc(x + (player.facing > 0 ? -11 : 11), y + 6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hood and face.
  ctx.fillStyle = '#6b4e32';
  ctx.beginPath();
  ctx.arc(x, y - 18 + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(x + player.facing * 3, y - 17 + bob, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2b2b';
  ctx.beginPath();
  ctx.arc(x + player.facing * 5, y - 18 + bob, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // Torch in hand, when lit.
  if (player.torchLit) {
    const tx = x + player.facing * 14;
    const ty = y - 8 + bob;
    ctx.strokeStyle = '#5d3d1e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + player.facing * 8, y - 2);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    const fl = 8 + Math.sin(time * 15) * 2;
    ctx.fillStyle = '#f7a832';
    ctx.beginPath();
    ctx.moveTo(tx - 4, ty);
    ctx.quadraticCurveTo(tx, ty - fl, tx + 4, ty);
    ctx.closePath();
    ctx.fill();
  }
  // Gathering swing: a stone axe arcs through the air while the timer runs.
  if (player.actionTimer > 0) {
    const total = player.actionKind === 'chop' || player.actionKind === 'mine' ? 0.45 : 0.25;
    const k = clamp(1 - player.actionTimer / total, 0, 1);
    const a = -2.2 + k * 2.6;
    const hx = x + player.facing * 16;
    const hy = y - 10 + bob;
    const tipX = hx + Math.cos(a) * 16;
    const tipY = hy + Math.sin(a) * 16;
    ctx.strokeStyle = '#6e4f2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.fillStyle = player.hasAxe ? '#9a9aa2' : '#c9c9c9';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 14, a - 0.7, a);
    ctx.stroke();
  }
  // Eating: crumbs fly.
  if (player.eatTimer > 0.3) {
    ctx.fillStyle = '#c9a06a';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(x + player.facing * (6 + i * 3), y - 8 + i * 3, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** A wolf: grey, low-slung, eyes that catch the dark. The alpha is bigger, darker, red-eyed. */
export function drawWolf(ctx, wolf, cam, time) {
  const s = wolf.alpha ? 1.35 : 1;
  const x = wolf.x;
  const y = wolf.y;
  const dir = wolf.facing || 1;
  const alpha = wolf.dying > 0 ? clamp(wolf.dying / 0.6, 0, 1) : 1;
  const sink = wolf.dying > 0 ? (0.6 - wolf.dying) * 14 : 0;
  const howling = wolf.howlTimer > 0;
  const lunge = wolf.lungeTimer > 0 ? Math.sin((0.28 - wolf.lungeTimer) / 0.28 * Math.PI) * 8 : 0;
  const bob = howling ? 0 : Math.sin(wolf.walkPhase) * 1.5;
  const crouch = wolf.state === 'stalk' ? 2.5 : 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 16 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = wolf.alpha ? '#3d3d46' : wolf.state === 'chase' ? '#5a5a63' : '#6e6e78';
  const dark = wolf.alpha ? '#2e2e35' : '#4c4c55';
  ctx.fillStyle = body;
  // Body and tail.
  ctx.beginPath();
  ctx.ellipse(x, y + bob * 0.4 + crouch + sink, 17 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 15 * s * dir, y - 2 + sink);
  ctx.quadraticCurveTo(x - 24 * s * dir, y - 8 + sink, x - 22 * s * dir, y - 14 + sink);
  ctx.stroke();
  // Legs: a running cycle, slower while stalking.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  const step = Math.sin(wolf.walkPhase) * 4 * (wolf.state === 'stalk' ? 0.5 : 1);
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y + 4 + sink);
  ctx.lineTo(x - 9 * s + step, y + 9 + sink);
  ctx.moveTo(x + 9 * s, y + 4 + sink);
  ctx.lineTo(x + 9 * s - step, y + 9 + sink);
  ctx.stroke();
  // Head, ears, snout — raised while howling, forward while lunging.
  const hx = x + 17 * s * dir + lunge * dir;
  const hy = y - 5 + bob * 0.4 + crouch * 0.5 + sink - (howling ? 7 : 0);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(hx, hy, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 5 * s * dir, hy - 5 * s);
  ctx.lineTo(hx - 3 * s * dir, hy - 12 * s);
  ctx.lineTo(hx + 1 * s * dir, hy - 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(hx + 7 * s * dir, hy + 2, 5 * s, 3.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes: gold by night, red for the alpha — how you spot the pack coming.
  ctx.fillStyle = wolf.alpha ? '#ff3b30' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(hx + 3 * s * dir, hy - 2, wolf.alpha ? 2.4 : 1.8, 0, Math.PI * 2);
  ctx.fill();
  if (wolf.alpha) {
    // The alpha's mane: a dark ridge along the back.
    ctx.fillStyle = '#26262d';
    ctx.beginPath();
    ctx.ellipse(x - 2 * s, y - 7 * s + sink, 12 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hurt flash: a red tint while a stone just landed.
  if (wolf.fleeTimer > 0.6 && wolf.dying <= 0) {
    ctx.fillStyle = 'rgba(210,59,78,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, 18 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Health pips above a wounded wolf.
  if (wolf.hp < wolf.maxHp) {
    for (let i = 0; i < wolf.maxHp; i += 1) {
      ctx.fillStyle = i < wolf.hp ? (wolf.alpha ? '#ff3b30' : '#d23b4e') : 'rgba(0,0,0,0.4)';
      ctx.fillRect(x - 12 * s + i * (wolf.alpha ? 5 : 9), y - 28 * s, wolf.alpha ? 4 : 7, 3);
    }
  }
  ctx.restore();
  void time;
}

/** Leaves, embers, smoke, fireflies, butterflies, rain and shooting stars. */
export function drawParticles(ctx, world, cam, time) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const p of world.particles) {
    if (!onScreen(p.x, p.y, cam)) continue;
    if (p.kind === 'ember') {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = `rgba(247,168,50,${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'smoke') {
      const a = clamp(p.life / p.maxLife, 0, 1) * 0.3;
      ctx.fillStyle = `rgba(120,120,130,${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'firefly') {
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(time * 2 + p.phase));
      ctx.fillStyle = `rgba(190,255,120,${glow})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = '#c98a3d';
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.phase + p.life);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else if (p.kind === 'butterfly') {
      const flap = Math.sin(time * 18 + p.phase) * 0.7 + 0.3;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, flap);
      ctx.beginPath();
      ctx.ellipse(-p.size * 0.5, 0, p.size * 0.55, p.size * 0.4, -0.4, 0, Math.PI * 2);
      ctx.ellipse(p.size * 0.5, 0, p.size * 0.55, p.size * 0.4, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'rain') {
      ctx.strokeStyle = 'rgba(180,200,230,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3, p.y + 12);
      ctx.stroke();
    }
  }
  // A shooting star streaks across the night, if one is falling.
  if (world.shootingStar) {
    const st = world.shootingStar;
    ctx.strokeStyle = `rgba(255,255,255,${clamp(st.life, 0, 1) * 0.9})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(st.x, st.y);
    ctx.lineTo(st.x - st.vx * 0.12, st.y - st.vy * 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

/** Night falls as a dark sheet with holes of warm light cut around the player. */
export function drawLighting(ctx, state, cam, time) {
  const { world, player } = state;
  const daylight = daylightAt(world.clock);
  const night = 1 - daylight;
  if (night < 0.03) {
    // A dusk wash is enough in daylight: warm orange as the sun goes down.
    if (daylight < 0.85) {
      ctx.fillStyle = `rgba(255,122,40,${(0.85 - daylight) * 0.35})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    return;
  }
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(7,10,34,${0.74 * night})`;
  lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, radius, strength) => {
    const sx = wx - cam.x;
    const sy = wy - cam.y;
    const g = lctx.createRadialGradient(sx, sy, 0, sx, sy, radius);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(sx, sy, radius, 0, Math.PI * 2);
    lctx.fill();
  };
  punch(player.x, player.y, 150, 0.85);
  if (player.torchLit) punch(player.x, player.y, 210 + Math.sin(time * 13) * 8, 0.95);
  for (const fire of world.campfires) {
    punch(fire.x, fire.y - 6, 265 + Math.sin(time * 11 + fire.x) * 12, 0.97);
  }
  for (const shelter of world.shelters) {
    punch(shelter.x, shelter.y - 6, 120, 0.5);
  }
  // Moonlight: a soft wide glow from the top of the frame.
  const moon = lctx.createRadialGradient(VIEW.width * 0.8, -40, 0, VIEW.width * 0.8, -40, 420);
  moon.addColorStop(0, 'rgba(0,0,0,0.35)');
  moon.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = moon;
  lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.drawImage(lightCanvas, 0, 0);
  // Dusk keeps a warm edge while the dark closes in.
  if (daylight > 0.15 && daylight < 0.85) {
    ctx.fillStyle = `rgba(255,110,40,${(0.85 - daylight) * 0.2})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

/** Stars over the night: fixed points that twinkle, drawn after the dark. */
export function drawStars(ctx, world, time) {
  const night = 1 - daylightAt(world.clock);
  if (night < 0.5) return;
  for (let i = 0; i < 70; i += 1) {
    // A hash of the index places each star: same sky every frame.
    const hx = (i * 2654435761) % 1280;
    const hy = (i * 40503 + 97) % 360;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.7 + i * 1.3));
    ctx.fillStyle = `rgba(240,244,255,${tw * night * 0.85})`;
    const r = i % 7 === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // The moon itself: a pale disc in the top-right sky.
  ctx.fillStyle = `rgba(223,230,242,${0.9 * night})`;
  ctx.beginPath();
  ctx.arc(VIEW.width * 0.8, 66, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(180,190,210,${0.5 * night})`;
  ctx.beginPath();
  ctx.arc(VIEW.width * 0.8 - 7, 60, 5, 0, Math.PI * 2);
  ctx.arc(VIEW.width * 0.8 + 6, 74, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/** Rain streaks and cloud shadows drift over the whole frame. */
export function drawWeather(ctx, world, cam) {
  if (world.rain > 0.3) {
    ctx.fillStyle = `rgba(90,110,150,${(world.rain - 0.3) * 0.12})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

export function drawCloudShadows(ctx, world, cam) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = 'rgba(20,30,60,0.08)';
  for (const cloud of world.clouds) {
    ctx.beginPath();
    ctx.ellipse(cloud.x, cloud.y + 160, 190 * cloud.scale, 55 * cloud.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The HUD: health, hunger, the day clock, the inventory, prompts and toasts. */
export function drawHUD(ctx, state, time) {
  const { world, player, wolves } = state;
  drawTopBar(ctx, world, player);
  drawInventory(ctx, player);
  drawPrompt(ctx, world, player);
  drawMessage(ctx, world);
  drawObjective(ctx, world, player);
  // Wolf warning: a red banner and a pulse when the pack is close.
  const near = wolves.some((w) => distance(w.x, w.y, player.x, player.y) < 300);
  const alphaNear = wolves.some((w) => w.alpha && distance(w.x, w.y, player.x, player.y) < 420);
  if (alphaNear && !player.dead) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    ctx.fillStyle = `rgba(255,59,48,${0.6 + pulse * 0.35})`;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠  THE ALPHA HUNTS  ⚠', VIEW.width / 2, 118);
  } else if (near && !player.dead) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    ctx.fillStyle = `rgba(210,59,78,${0.55 + pulse * 0.3})`;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠  WOLVES NEAR  ⚠', VIEW.width / 2, 118);
  }
  if (player.hunger < 25 && !player.dead) {
    ctx.fillStyle = `rgba(210,59,78,${0.12 + 0.08 * Math.sin(time * 5)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('You are starving — eat something!', VIEW.width / 2, 148);
  }
}

/** The objective line: what this part of the day is for. */
function drawObjective(ctx, world, player) {
  const clock = world.clock;
  let text;
  if (player.dead) return;
  if (clock < 8) text = 'Dawn breaks — the valley is yours, gather fast';
  else if (clock < 70) text = 'Daylight — chop, pick, build before dusk';
  else if (clock < 88) text = 'Dusk — light a fire, raise a shelter, or run';
  else text = 'Night — stay by the fire, or sleep in your shelter';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillStyle = 'rgba(242,232,213,0.85)';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, 106);
}

function drawTopBar(ctx, world, player) {
  // A dark ribbon the bars sit on, gold-trimmed.
  ctx.fillStyle = 'rgba(12,16,10,0.55)';
  roundRect(ctx, 12, 10, 430, 66, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,169,78,0.6)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 12, 10, 430, 66, 10);
  ctx.stroke();
  drawBar(ctx, 26, 22, 200, 16, player.health / 100, '#d23b4e', '#5c1f27', '♥');
  ctx.fillStyle = '#f2e8d5';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Health  ${Math.ceil(player.health)}`, 238, 35);
  drawBar(ctx, 26, 48, 200, 16, player.hunger / 100, '#e8862e', '#5c3a1a', '🍗');
  ctx.fillText(`Hunger  ${Math.ceil(player.hunger)}`, 238, 61);
  // Day clock: a dial with the sun and moon on it, and a progress arc.
  const cx = VIEW.width / 2;
  const cy = 42;
  ctx.fillStyle = 'rgba(12,16,10,0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8a94e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.stroke();
  const progress = world.clock / 120;
  ctx.strokeStyle = '#f7c948';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.stroke();
  const angle = (world.clock / 120) * Math.PI * 2 - Math.PI / 2;
  const isDay = daylightAt(world.clock) > 0.5;
  const dotX = cx + Math.cos(angle) * 21;
  const dotY = cy + Math.sin(angle) * 21;
  ctx.fillStyle = isDay ? '#f7c948' : '#dfe6f2';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 7, 0, Math.PI * 2);
  ctx.fill();
  // Weather glyph beside the dial.
  const wx = cx + 44;
  ctx.font = '16px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2e8d5';
  ctx.fillText(world.weather === 'rain' ? '🌧' : world.weather === 'cloudy' ? '☁' : '☀', wx, cy + 6);
  ctx.fillStyle = '#f2e8d5';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${world.day} · ${phaseName(world.clock)}`, cx, 92);
  // Score, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(12,16,10,0.55)';
  roundRect(ctx, VIEW.width - 268, 10, 256, 66, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,169,78,0.6)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, VIEW.width - 268, 10, 256, 66, 10);
  ctx.stroke();
  ctx.fillStyle = '#f2e8d5';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`Days survived  ${player.daysSurvived}`, VIEW.width - 26, 35);
  ctx.fillText(`Wolves driven off  ${player.wolvesDrivenOff}`, VIEW.width - 26, 61);
  if (player.pelts > 0 || player.sheltersBuilt > 0) {
    ctx.fillStyle = '#f7c948';
    ctx.font = 'bold 13px Georgia, serif';
    const bits = [];
    if (player.pelts > 0) bits.push(`🐺 ${player.pelts} pelt${player.pelts === 1 ? '' : 's'}`);
    if (player.sheltersBuilt > 0) bits.push('⛺ shelter');
    ctx.fillText(bits.join(' · '), VIEW.width - 26, 84);
  }
  if (player.hasAxe) {
    ctx.fillStyle = '#d8c9a8';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('🪓 stone axe', VIEW.width - 26, player.pelts > 0 || player.sheltersBuilt > 0 ? 100 : 84);
  }
}

function drawBar(ctx, x, y, w, h, frac, color, dark, icon) {
  ctx.fillStyle = dark;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    roundRect(ctx, x, y, Math.max(w * frac, h), h, h / 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f2e8d5';
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(icon, x - 20, y + h - 2);
}

function drawInventory(ctx, player) {
  const slot = 58;
  const gap = 7;
  const total = ITEMS.length * (slot + gap) - gap;
  const x0 = (VIEW.width - total) / 2;
  const y0 = VIEW.height - 84;
  ctx.fillStyle = 'rgba(12,16,10,0.55)';
  roundRect(ctx, x0 - 12, y0 - 10, total + 24, slot + 22, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,169,78,0.5)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x0 - 12, y0 - 10, total + 24, slot + 22, 12);
  ctx.stroke();
  ITEMS.forEach((item, i) => {
    const x = x0 + i * (slot + gap);
    const selected = player.selected === item.id;
    ctx.fillStyle = selected ? 'rgba(216,169,78,0.9)' : 'rgba(40,48,32,0.85)';
    roundRect(ctx, x, y0, slot, slot, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#f7c948' : 'rgba(242,232,213,0.35)';
    ctx.lineWidth = selected ? 3 : 1;
    roundRect(ctx, x, y0, slot, slot, 8);
    ctx.stroke();
    drawIcon(ctx, item.id, x + slot / 2, y0 + 26, 28);
    const count = player.inv[item.id] || 0;
    ctx.fillStyle = '#f2e8d5';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(count), x + slot - 7, y0 + slot - 7);
    ctx.fillStyle = '#d8c9a8';
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(item.key, x + 6, y0 + 13);
  });
}

function drawPrompt(ctx, world, player) {
  const text = interactPrompt(world, player);
  ctx.font = '15px Georgia, serif';
  const w = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(12,16,10,0.55)';
  roundRect(ctx, (VIEW.width - w) / 2 - 14, VIEW.height - 128, w + 28, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#f2e8d5';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, VIEW.height - 110);
  // Fire fuel, when a campfire is close enough to feed.
  const fire = nearestCampfire(world, player.x, player.y, 130);
  if (fire) {
    const label = `Fire fuel  ${Math.ceil(fire.fuel)}s — F feeds wood`;
    ctx.font = '13px Georgia, serif';
    const fw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(12,16,10,0.55)';
    roundRect(ctx, (VIEW.width - fw) / 2 - 12, VIEW.height - 160, fw + 24, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#f7a832';
    ctx.fillText(label, VIEW.width / 2, VIEW.height - 144);
  }
  // Shelter hint, when one stands close by.
  const shelter = nearestShelter(world, player.x, player.y, 130);
  if (shelter) {
    const label = 'Shelter — wolves keep clear · E sleeps till dawn (night only)';
    ctx.font = '13px Georgia, serif';
    const sw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(12,16,10,0.55)';
    roundRect(ctx, (VIEW.width - sw) / 2 - 12, VIEW.height - 160 - (fire ? 28 : 0), sw + 24, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#9be26a';
    ctx.fillText(label, VIEW.width / 2, VIEW.height - 144 - (fire ? 28 : 0));
  }
}

function drawMessage(ctx, world) {
  if (!world.message) return;
  ctx.font = 'bold 18px Georgia, serif';
  const w = ctx.measureText(world.message).width;
  ctx.fillStyle = 'rgba(12,16,10,0.65)';
  roundRect(ctx, (VIEW.width - w) / 2 - 16, 168, w + 32, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(world.message, VIEW.width / 2, 190);
}

/** A red edge when hurt, a dark edge always: the frame holds together. */
export function drawVignette(ctx, state) {
  const g = ctx.createRadialGradient(
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45,
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.85,
  );
  const hurt = state.player.hurtTimer > 0 ? 0.35 : 0;
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(${hurt > 0 ? '120,10,10' : '0,0,0'},${0.28 + hurt})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

/** Title screen over a slow dawn pan of the valley. */
export function drawTitle(ctx, state, time) {
  drawWorldBackdrop(ctx, state, time);
  ctx.fillStyle = 'rgba(10,14,8,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7c948';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('LAST EMBER', VIEW.width / 2, 200);
  ctx.fillStyle = '#f2e8d5';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('The Vale Wakes', VIEW.width / 2, 244);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#d8c9a8';
  ctx.fillText('Gather by day. Build a fire and a shelter. The alpha hunts at night.', VIEW.width / 2, 290);
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(247,201,72,${pulse})`;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('CLICK OR PRESS ENTER TO PLAY', VIEW.width / 2, 380);
  ctx.fillStyle = '#f2e8d5';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('WASD move · E gather / sleep · B campfire · V shelter · X stone axe · T torch · Q eat · C cook', VIEW.width / 2, 448);
  ctx.fillText('Chop wood, pick berries and herbs, break stone — then light a fire before dark.', VIEW.width / 2, 476);
  ctx.fillStyle = '#d8c9a8';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('An original game · art, sounds and names made for this valley · no network, no downloads', VIEW.width / 2, 540);
}

/** The world behind a menu: a slow pan across the valley at dawn. */
export function drawWorldBackdrop(ctx, state, time) {
  const { world, player } = state;
  const panX = 500 + Math.sin(time * 0.05) * 420;
  const panY = 620 + Math.cos(time * 0.04) * 220;
  const cam = { x: clamp(panX, 0, WORLD.width - VIEW.width), y: clamp(panY, 0, WORLD.height - VIEW.height) };
  // The forager stands off to the lower left, clear of the centred lines:
  // at the middle of the screen they would sit on top of the call to play.
  const fake = { ...player, x: panX + VIEW.width * 0.20, y: panY + VIEW.height * 0.72 };
  drawGround(ctx, world, cam, time);
  drawPond(ctx, world, cam, time);
  drawDecor(ctx, world, cam, time);
  const keep = state.wolves;
  state.wolves = [];
  drawEntities(ctx, { ...state, player: fake, wolves: [] }, cam, time);
  state.wolves = keep;
  drawParticles(ctx, world, cam, time);
  drawLighting(ctx, { ...state, player: fake }, cam, time);
  void time;
}

/** Pause overlay. */
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,14,8,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2e8d5';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 320);
  ctx.font = '18px Georgia, serif';
  ctx.fillText('Press P to keep surviving · M to mute', VIEW.width / 2, 366);
}

/** Game over: the valley claims another forager. */
export function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(12,6,6,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d23b4e';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('THE VALE CLAIMS ANOTHER', VIEW.width / 2, 260);
  ctx.fillStyle = '#f2e8d5';
  ctx.font = '22px Georgia, serif';
  ctx.fillText(`You survived ${state.player.daysSurvived} day${state.player.daysSurvived === 1 ? '' : 's'} and drove off ${state.player.wolvesDrivenOff} wolves.`, VIEW.width / 2, 320);
  if (state.player.pelts > 0) {
    ctx.fillStyle = '#f7c948';
    ctx.fillText(`Alpha pelts taken: ${state.player.pelts}`, VIEW.width / 2, 356);
  }
  ctx.fillStyle = '#f2e8d5';
  ctx.fillText(`Stones thrown: ${state.player.stonesThrown}`, VIEW.width / 2, state.player.pelts > 0 ? 392 : 356);
  const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 300);
  ctx.fillStyle = `rgba(247,201,72,${pulse})`;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('PRESS R TO TRY AGAIN', VIEW.width / 2, 460);
}

function onScreen(x, y, cam) {
  return x > cam.x - 80 && x < cam.x + VIEW.width + 80 && y > cam.y - 80 && y < cam.y + VIEW.height + 80;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** One inventory icon, drawn in the HUD's painted style. */
export function drawIcon(ctx, id, x, y, size) {
  const s = size / 30;
  ctx.save();
  ctx.translate(x, y);
  if (id === 'wood') {
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(-11 * s, -5 * s, 22 * s, 10 * s);
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.arc(11 * s, 0, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6e4f2a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(11 * s, 0, 3 * s, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'stone') {
    ctx.fillStyle = '#8d8d94';
    ctx.beginPath();
    ctx.moveTo(-11 * s, 6 * s);
    ctx.lineTo(-5 * s, -8 * s);
    ctx.lineTo(8 * s, -9 * s);
    ctx.lineTo(12 * s, 5 * s);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'berry') {
    ctx.fillStyle = '#d23b4e';
    ctx.beginPath();
    ctx.arc(-5 * s, 2 * s, 5 * s, 0, Math.PI * 2);
    ctx.arc(5 * s, 2 * s, 5 * s, 0, Math.PI * 2);
    ctx.arc(0, -6 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4d8440';
    ctx.fillRect(-1, -12 * s, 2, 5 * s);
  } else if (id === 'mushroom') {
    ctx.fillStyle = '#e8e0c8';
    ctx.fillRect(-2.5 * s, -2 * s, 5 * s, 10 * s);
    ctx.fillStyle = '#c94f3d';
    ctx.beginPath();
    ctx.arc(0, -2 * s, 9 * s, Math.PI, 0);
    ctx.fill();
  } else if (id === 'herb') {
    ctx.strokeStyle = '#3f7a3a';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(-6 * s, 10 * s);
    ctx.lineTo(-8 * s, -4 * s);
    ctx.moveTo(0, 10 * s);
    ctx.lineTo(0, -8 * s);
    ctx.moveTo(6 * s, 10 * s);
    ctx.lineTo(8 * s, -4 * s);
    ctx.stroke();
    ctx.fillStyle = '#7fc95a';
    ctx.beginPath();
    ctx.ellipse(0, -9 * s, 7 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9be26a';
    ctx.beginPath();
    ctx.arc(0, -10 * s, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'meat') {
    ctx.fillStyle = '#d96a6a';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 10 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8e0c8';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(9 * s, 2 * s);
    ctx.lineTo(13 * s, -4 * s);
    ctx.stroke();
  } else if (id === 'cooked') {
    ctx.fillStyle = '#a8642e';
    ctx.beginPath();
    ctx.ellipse(0, 1 * s, 10 * s, 6.5 * s, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(10 * s, -3 * s, 3 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'torch') {
    ctx.strokeStyle = '#5d3d1e';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(0, 10 * s);
    ctx.lineTo(0, -2 * s);
    ctx.stroke();
    ctx.fillStyle = '#f7a832';
    ctx.beginPath();
    ctx.moveTo(-5 * s, -2 * s);
    ctx.quadraticCurveTo(0, -14 * s, 5 * s, -2 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
