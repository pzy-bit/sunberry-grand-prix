// Item boxes and the four pickups they hand out. Position-weighted rolls are
// the comeback engine: leaders draw defence, the tail draws speed and teeth.

import { pointAt } from './track.js';

export const BOX_ROWS = [0.045, 0.21, 0.38, 0.565, 0.74, 0.915];

export function createItemBoxes(track) {
  const boxes = [];
  for (const f of BOX_ROWS) {
    for (const lateral of [-42, 0, 42]) {
      const p = pointAt(track, f * track.length, lateral);
      boxes.push({ x: p.x, y: p.y, lateral, respawn: 0, phase: f * 20 + lateral });
    }
  }
  return boxes;
}

// position is 1..8. Returns an item key from config.ITEMS.
export function rollItem(position, rand = Math.random) {
  const table = position <= 2
    ? [['shield', 38], ['slick', 34], ['turbo', 20], ['acorn', 8]]
    : position <= 5
      ? [['turbo', 34], ['acorn', 26], ['shield', 20], ['slick', 20]]
      : [['turbo', 44], ['acorn', 34], ['shield', 12], ['slick', 10]];
  let roll = rand() * 100;
  for (const [key, weight] of table) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return 'turbo';
}

export function updateItemBoxes(boxes, dt) {
  for (const box of boxes) {
    if (box.respawn > 0) box.respawn = Math.max(0, box.respawn - dt);
  }
}

// A seeker acorn: launched forward, it curves toward the nearest kart ahead
// of its owner and spins exactly that kart, once.
export function launchAcorn(owner) {
  return {
    x: owner.x + Math.cos(owner.angle) * 34,
    y: owner.y + Math.sin(owner.angle) * 34,
    vx: Math.cos(owner.angle) * 520,
    vy: Math.sin(owner.angle) * 520,
    owner, life: 4.5, target: null,
  };
}

export function steerAcorn(acorn, karts, dt) {
  if (!acorn.target || acorn.target.finished) {
    let best = null, bestGap = Infinity;
    for (const kart of karts) {
      if (kart === acorn.owner || kart.spin > 0) continue;
      const gap = kart.progress - acorn.owner.progress;
      if (gap > 0 && gap < bestGap) { bestGap = gap; best = kart; }
    }
    acorn.target = best;
  }
  const speed = 560;
  if (acorn.target) {
    const want = Math.atan2(acorn.target.y - acorn.y, acorn.target.x - acorn.x);
    const have = Math.atan2(acorn.vy, acorn.vx);
    let turn = want - have;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    const next = have + Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
    acorn.vx = Math.cos(next) * speed;
    acorn.vy = Math.sin(next) * speed;
  }
  acorn.x += acorn.vx * dt;
  acorn.y += acorn.vy * dt;
  acorn.life -= dt;
}

export function dropSlick(owner) {
  return {
    x: owner.x - Math.cos(owner.angle) * 40,
    y: owner.y - Math.sin(owner.angle) * 40,
    owner, life: 14, arm: 0.8, phase: Math.random() * 6,
  };
}
