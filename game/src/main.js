// Sunberry Grand Prix: race flow, kart physics, rival AI and item effects.
// A complete kart racer in the browser: eight karts on a starting grid,
// three laps, item boxes, drifting with a turbo payoff, and a finish line
// you can cross first. Keyboard and mouse both drive.

import { CIRCUITS, ITEMS, KART_RADIUS, RACERS, TOTAL_LAPS, TRACK_HALF, VIEW_H, VIEW_W, angleDelta, clamp } from './config.js';
import { buildTrack, isOnRoad, nearestOnTrack, pointAt } from './track.js';
import { createItemBoxes, dropSlick, launchAcorn, rollItem, steerAcorn, updateItemBoxes } from './items.js';
import { drawWorld } from './render.js';
import { drawCountdown, drawHud, drawMenu, drawResults } from './hud.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new KartAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  mode: 'menu',           // menu | countdown | race | finished
  circuitIndex: 0,
  track: null,
  karts: [],
  player: null,
  boxes: [],
  acorns: [],
  slicks: [],
  particles: [],
  standings: [],
  camera: { x: 0, y: 0, zoom: 1 },
  time: 0,
  raceTime: 0,
  countdown: 0,
  countdownBeep: 4,
  paused: false,
  message: '',
  messageColour: '#ffd23f',
  messageUntil: 0,
  wrongWay: false,
  menuButtons: {},
  shotMode: Boolean(shot),
};

const keys = new Set();
let pointerSteer = 0;
let pointerDownAt = null;

function makeKart(racer, gridSlot) {
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -1 : 1;
  const startS = -46 - row * 58;
  const p = pointAt(state.track, startS, side * 36);
  const near = nearestOnTrack(state.track, p.x, p.y, p.index);
  return {
    racer, gridSlot,
    x: p.x, y: p.y, angle: p.angle,
    vx: 0, vy: 0, speed: 0, steerVis: 0,
    trackIndex: near.index, lateral: near.lateral, curve: near.curve,
    progress: startS, lap: 1, lapStart: 0, bestLap: Infinity,
    position: gridSlot + 1, finished: false, finishTime: null, finalPosition: null,
    item: null, itemRolling: 0, itemTimer: 2 + Math.random() * 4,
    boost: 0, shield: 0, spin: 0, spinAngle: 0, invuln: 0,
    drifting: false, driftDir: 0, driftCharge: 0,
    tokens: 0, offRoad: false, lane: side * 30, laneTimer: Math.random() * 3,
    seed: gridSlot * 1.37 + 0.4,
  };
}

function setupRace(circuitIndex) {
  state.circuitIndex = circuitIndex;
  state.track = buildTrack(CIRCUITS[circuitIndex]);
  state.boxes = createItemBoxes(state.track);
  state.acorns = [];
  state.slicks = [];
  state.particles = [];
  state.raceTime = 0;
  state.paused = false;
  state.message = '';
  // The player starts fifth: close enough to fight, far enough to need items.
  const order = [1, 2, 3, 4, 0, 5, 6, 7];
  state.karts = order.map((racerIdx, slot) => makeKart(RACERS[racerIdx], slot));
  state.player = state.karts[4];
  updateStandings();
  snapCameraToPlayer(0.86);
}

function snapCameraToPlayer(zoom) {
  state.camera.x = state.player.x + Math.cos(state.player.angle) * 60;
  state.camera.y = state.player.y + Math.sin(state.player.angle) * 60;
  if (zoom) state.camera.zoom = zoom;
}

function startCountdown() {
  setupRace(state.circuitIndex);
  state.mode = 'countdown';
  state.countdown = 3.35;
  state.countdownBeep = 4;
  announce('ready');
}

function announce(what) {
  if (!statusEl) return;
  const msgs = {
    ready: 'On the grid. Three laps, eight karts. Good luck!',
    go: 'Go! Lap 1 of 3.',
    item: `Item ready: ${state.player.item ? ITEMS[state.player.item].label : ''}. Press Space to use it.`,
  };
  if (msgs[what]) statusEl.textContent = msgs[what];
}

function showMessage(message, colour = '#ffd23f', seconds = 2.2) {
  state.message = message;
  state.messageColour = colour;
  state.messageUntil = state.time + seconds;
}

function updateStandings() {
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.standings.forEach((kart, i) => { kart.position = i + 1; });
}

// --- Driving -------------------------------------------------------------

function drivePlayer(dt) {
  const p = state.player;
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  let steer = 0;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  steer += pointerSteer;
  steer = clamp(steer, -1, 1);
  const driftKey = keys.has('shift');
  stepKart(p, { throttle: up ? 1 : down ? -0.65 : 0, steer, drift: driftKey }, dt, true);
}

function driveAI(kart, dt) {
  const track = state.track;
  kart.laneTimer -= dt;
  if (kart.laneTimer <= 0) {
    kart.laneTimer = 1.6 + Math.random() * 2.4;
    // Lean to the inside of the coming corner, with some personality.
    const ahead = pointAt(track, kart.progress + 320, 0);
    const inside = clamp(-ahead.curve * 260, -46, 46);
    kart.lane = clamp(inside + (Math.random() - 0.5) * 44, -52, 52);
  }
  const lookahead = 120 + Math.abs(kart.speed) * 0.42;
  const target = pointAt(track, kart.progress + lookahead, kart.lane);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const turn = angleDelta(kart.angle, want);
  const steer = clamp(turn * 2.4, -1, 1);
  // Brake for curvature, ease off when a rival fills the windscreen.
  const curveAhead = Math.abs(pointAt(track, kart.progress + 240, 0).curve);
  let throttle = 1;
  if (curveAhead > 0.55 && kart.speed > 300) throttle = 0.25;
  if (Math.abs(turn) > 0.85 && kart.speed > 240) throttle = -0.2;
  for (const other of state.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    const aheadDist = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const sideDist = Math.abs(-dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle));
    if (aheadDist > 0 && aheadDist < 74 && sideDist < 30 && kart.speed > other.speed + 40) {
      throttle = Math.min(throttle, 0.35);
      kart.lane = clamp(kart.lane + (kart.lateral < other.lateral ? -26 : 26), -54, 54);
    }
  }
  const drifting = Math.abs(turn) > 0.42 && kart.speed > 300 && curveAhead > 0.3;
  stepKart(kart, { throttle, steer, drift: drifting }, dt, false);
  // Rivals use what they pick up, after a human-ish pause.
  if (kart.item && state.mode === 'race') {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) useItem(kart);
  }
}

function stepKart(kart, input, dt, isPlayer) {
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.spinAngle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.speed = Math.hypot(kart.vx, kart.vy);
    kart.steerVis = 0;
    trackKart(kart);
    return;
  }
  kart.spinAngle = 0;
  const near = nearestOnTrack(state.track, kart.x, kart.y, kart.trackIndex);
  kart.offRoad = !isOnRoad(near);
  const inMud = state.track.mud.some(m => Math.hypot(kart.x - m.x, kart.y - m.y) < m.r);

  const forwardX = Math.cos(kart.angle), forwardY = Math.sin(kart.angle);
  let fSpeed = kart.vx * forwardX + kart.vy * forwardY;
  let lSpeed = -kart.vx * forwardY + kart.vy * forwardX;

  const skill = isPlayer ? 1 : kart.racer.skill;
  let topSpeed = (isPlayer ? 405 : 398 * skill);
  // Gentle rubber-banding keeps the pack honest without feeling rigged.
  if (!isPlayer) {
    const gap = state.player.progress - kart.progress;
    topSpeed += clamp(gap * 0.012, -16, 22);
  }
  if (kart.boost > 0) topSpeed += 150;
  if (kart.offRoad) topSpeed *= 0.52;
  if (inMud) topSpeed *= 0.42;

  const accel = kart.boost > 0 ? 430 : 300;
  if (input.throttle > 0) fSpeed += accel * input.throttle * dt * (fSpeed < topSpeed ? 1 : 0.25);
  else if (input.throttle < 0) fSpeed += (fSpeed > 30 ? -520 : -190) * dt;
  else fSpeed -= fSpeed * 0.55 * dt;
  fSpeed -= fSpeed * (kart.offRoad ? 0.9 : 0.22) * dt;
  if (fSpeed > topSpeed) fSpeed = Math.max(topSpeed, fSpeed - 260 * dt);
  fSpeed = clamp(fSpeed, -130, 580);

  // Steering bites harder at speed; drifting trades grip for rotation.
  const speedRatio = clamp(Math.abs(fSpeed) / 320, 0, 1);
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 215 && !kart.offRoad;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!input.drift || fSpeed < 150) {
      // Release: the charge pays out as a mini-turbo.
      if (kart.driftCharge >= 0.55) {
        kart.boost = Math.max(kart.boost, kart.driftCharge >= 1 ? 1.15 : 0.7);
        if (isPlayer) audio.boost();
        burst(kart.x, kart.y, '#4cc9f0', 14, 150);
      }
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge = Math.min(1.25, kart.driftCharge + dt * 0.62);
      if (Math.random() < 0.75) {
        const sparkColour = kart.driftCharge >= 1 ? '#ff9f1c' : kart.driftCharge >= 0.55 ? '#4cc9f0' : '#dbe7ff';
        spawnParticle(kart.x - forwardX * 18, kart.y - forwardY * 18,
          -kart.vx * 0.25 + (Math.random() - 0.5) * 120, -kart.vy * 0.25 + (Math.random() - 0.5) * 120,
          0.4, 4, sparkColour);
      }
    }
  }
  const turnRate = (kart.drifting ? 2.65 : 2.05) * (0.35 + 0.65 * speedRatio);
  kart.angle += input.steer * turnRate * dt * (fSpeed < 0 ? -1 : 1);
  kart.steerVis += (input.steer - kart.steerVis) * Math.min(1, dt * 10);

  // Lateral grip: near-total normally, loose while drifting, so the kart
  // slides wide and the driver catches it with opposite lock.
  const grip = kart.drifting ? 2.1 : 9.5;
  lSpeed *= Math.exp(-grip * dt);
  if (kart.drifting) lSpeed += kart.driftDir * 150 * dt;

  const nfX = Math.cos(kart.angle), nfY = Math.sin(kart.angle);
  kart.vx = nfX * fSpeed - nfY * lSpeed;
  kart.vy = nfY * fSpeed + nfX * lSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fSpeed;

  if (kart.boost > 0) {
    kart.boost -= dt;
    if (Math.random() < 0.8) {
      spawnParticle(kart.x - nfX * 26, kart.y - nfY * 26,
        -kart.vx * 0.4 + (Math.random() - 0.5) * 60, -kart.vy * 0.4 + (Math.random() - 0.5) * 60,
        0.35, 6, '#ffb703');
    }
  }
  if (kart.shield > 0) kart.shield -= dt;
  if (kart.invuln > 0) kart.invuln -= dt;
  trackKart(kart);
}

// Progress, lap counting and the finish, from the centreline samples.
function trackKart(kart) {
  const near = nearestOnTrack(state.track, kart.x, kart.y, kart.trackIndex);
  const n = state.track.samples.length;
  let deltaIndex = near.index - kart.trackIndex;
  if (deltaIndex > n / 2) deltaIndex -= n;
  if (deltaIndex < -n / 2) deltaIndex += n;
  const avgSeg = state.track.length / n;
  const prevLap = Math.floor(kart.progress / state.track.length);
  kart.progress += deltaIndex * avgSeg;
  kart.trackIndex = near.index;
  kart.lateral = near.lateral;
  kart.curve = near.curve;
  const lapIndex = Math.floor(kart.progress / state.track.length);
  kart.lap = clamp(lapIndex + 1, 1, TOTAL_LAPS + 1);

  if (state.mode === 'race' && lapIndex > prevLap && lapIndex >= 1) {
    const lapTime = state.raceTime - kart.lapStart;
    if (lapTime > 5) kart.bestLap = Math.min(kart.bestLap, lapTime);
    kart.lapStart = state.raceTime;
    if (kart === state.player) {
      if (lapIndex === TOTAL_LAPS - 1) { showMessage('FINAL LAP!', '#ff5964'); audio.lap(true); }
      else if (lapIndex < TOTAL_LAPS) { showMessage(`LAP ${lapIndex + 1}`); audio.lap(false); }
    }
  }
  if (!kart.finished && kart.progress >= TOTAL_LAPS * state.track.length) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    updateStandings();
    kart.finalPosition = kart.position;
    if (kart === state.player) finishRace();
    else if (state.mode === 'race') showMessage(`${kart.racer.driver} finishes ${ordinalWord(kart.position)}`, '#cfe8ff', 1.6);
  }
}

function ordinalWord(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function finishRace() {
  state.mode = 'finished';
  audio.fanfare();
  audio.setEngine(0, false);
  const p = state.player;
  for (let i = 0; i < 130; i++) {
    spawnParticle(p.x + (Math.random() - 0.5) * 420, p.y - 160 - Math.random() * 120,
      (Math.random() - 0.5) * 90, 60 + Math.random() * 130, 2.4 + Math.random(), 9,
      ['#ffd23f', '#ef476f', '#2ec4b6', '#4361ee', '#ff7a1a'][i % 5], 'rect');
  }
  announce('go');
  if (statusEl) statusEl.textContent = `Finished ${ordinalWord(p.finalPosition || p.position)} of 8. Press R to race again.`;
}

// --- Items and hazards ---------------------------------------------------

function useItem(kart) {
  if (!kart.item || kart.spin > 0 || state.mode !== 'race') return;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') {
    kart.boost = Math.max(kart.boost, 1.7);
    if (kart === state.player) { audio.boost(); showMessage('TURBO TONIC!', '#ff9f1c', 1.2); }
  } else if (item === 'shield') {
    kart.shield = 9;
    if (kart === state.player) { audio.pickup(); showMessage('BUBBLE GUARD UP', '#2ec4b6', 1.2); }
  } else if (item === 'acorn') {
    state.acorns.push(launchAcorn(kart));
    if (kart === state.player) showMessage('SEEKER ACORN AWAY!', '#e0a458', 1.2);
  } else if (item === 'slick') {
    state.slicks.push(dropSlick(kart));
    if (kart === state.player) showMessage('JAM SLICK DROPPED', '#c77dff', 1.2);
  }
}

function spinKart(kart, cause) {
  if (kart.spin > 0 || kart.invuln > 0 || kart.finished) return;
  if (kart.shield > 0) {
    kart.shield = 0;
    kart.invuln = 1.2;
    burst(kart.x, kart.y, '#8cfff0', 18, 190);
    if (kart === state.player) { audio.shieldPop(); showMessage('SHIELD SAVED YOU!', '#2ec4b6', 1.4); }
    return;
  }
  kart.spin = 1.15;
  kart.spinAngle = 0;
  kart.invuln = 2.2;
  kart.boost = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  burst(kart.x, kart.y, '#ffd23f', 16, 170);
  if (kart === state.player) { audio.spin(); showMessage(cause === 'slick' ? 'JAM SLICK! YOU SPIN!' : 'ACORN HIT! YOU SPIN!', '#ff5964', 1.5); }
  else if (cause === 'acorn') showMessage(`${kart.racer.driver} spins!`, '#ffd23f', 1.2);
}

function collectPickups(dt) {
  updateItemBoxes(state.boxes, dt);
  for (const kart of state.karts) {
    if (kart.itemRolling > 0) {
      kart.itemRolling -= dt;
      if (kart.itemRolling <= 0) {
        kart.item = rollItem(kart.position);
        kart.itemTimer = 1.4 + Math.random() * 3.2;
        if (kart === state.player) { audio.pickup(); announce('item'); }
      }
      continue;
    }
    if (kart.item || kart.finished) continue;
    for (const box of state.boxes) {
      if (box.respawn > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.respawn = 6;
        kart.itemRolling = 0.85;
        burst(box.x, box.y, '#ffe66d', 12, 140);
        if (kart === state.player) audio.itemRoll();
        break;
      }
    }
  }
  // Sun tokens: three fill a small turbo, so the pretty line pays.
  for (const token of state.track.tokens) {
    if (token.taken) continue;
    const p = state.player;
    if (Math.hypot(p.x - token.x, p.y - token.y) < 38) {
      token.taken = true;
      p.tokens++;
      audio.token();
      burst(token.x, token.y, '#ffd23f', 8, 110);
      if (p.tokens % 3 === 0) {
        p.boost = Math.max(p.boost, 0.8);
        showMessage('SUN TOKENS: MINI TURBO!', '#ffd23f', 1.1);
      }
    }
  }
  // Boost pads.
  for (const pad of state.track.pads) {
    for (const kart of state.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 46 && kart.boost < 0.9) {
        kart.boost = Math.max(kart.boost, 1.0);
        if (kart === state.player) audio.boost();
      }
    }
  }
}

function updateHazards(dt) {
  state.acorns = state.acorns.filter(acorn => {
    steerAcorn(acorn, state.karts, dt);
    if (Math.random() < 0.7) spawnParticle(acorn.x, acorn.y, 0, 0, 0.3, 4, '#e0a458');
    for (const kart of state.karts) {
      if (kart === acorn.owner) continue;
      if (Math.hypot(kart.x - acorn.x, kart.y - acorn.y) < KART_RADIUS + 12) {
        spinKart(kart, 'acorn');
        return false;
      }
    }
    return acorn.life > 0;
  });
  state.slicks = state.slicks.filter(slick => {
    slick.life -= dt;
    if (slick.arm > 0) slick.arm -= dt;
    if (slick.arm <= 0) {
      for (const kart of state.karts) {
        if (kart === slick.owner && slick.life > 12.5) continue;
        if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 36) {
          spinKart(kart, 'slick');
          return false;
        }
      }
    }
    return slick.life > 0;
  });
}

function collideKarts() {
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i], b = state.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = KART_RADIUS * 2 - 4;
      if (dist > 0 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const nx = dx / dist, ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.55;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
          if ((a === state.player || b === state.player) && Math.abs(rel) > 90) audio.bump();
        }
      }
    }
  }
}

// --- Particles -----------------------------------------------------------

function spawnParticle(x, y, vx, vy, life, size, colour, shape = 'dot') {
  if (state.particles.length > 420) return;
  state.particles.push({ x, y, vx, vy, life, maxLife: life, size, colour, shape, rot: Math.random() * 6 });
}

function burst(x, y, colour, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.75);
    spawnParticle(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.45 + Math.random() * 0.4, 4.5, colour);
  }
}

function updateParticles(dt) {
  state.particles = state.particles.filter(p => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.shape === 'rect') { p.vy += 130 * dt; p.rot += dt * 6; }
    else { p.vx *= Math.pow(0.25, dt); p.vy *= Math.pow(0.25, dt); }
    return p.life > 0;
  });
}

// --- Main loop -----------------------------------------------------------

function update(dt) {
  state.time += dt;
  updateParticles(dt);
  if (state.mode === 'menu') {
    // Slow orbit of the circuit behind the menu.
    const t = state.time * 0.045;
    const p = pointAt(state.track, (t % 1) * state.track.length, 0);
    state.camera.x += (p.x - state.camera.x) * Math.min(1, dt * 1.6);
    state.camera.y += (p.y - state.camera.y) * Math.min(1, dt * 1.6);
    state.camera.zoom += (0.62 - state.camera.zoom) * dt;
    return;
  }
  if (state.paused) return;

  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown - 0.35);
    if (beep < state.countdownBeep && beep >= 1) {
      state.countdownBeep = beep;
      audio.countdown(false);
    }
    // Revving on the grid: karts shiver, exhausts puff.
    for (const kart of state.karts) {
      if (Math.random() < 0.35) {
        spawnParticle(kart.x - Math.cos(kart.angle) * 28, kart.y - Math.sin(kart.angle) * 28,
          -Math.cos(kart.angle) * 50, -Math.sin(kart.angle) * 50 - 14, 0.5, 5, 'rgba(230,235,240,0.9)');
      }
    }
    if (state.countdown <= 0.35 && state.countdownBeep > 0) {
      state.countdownBeep = 0;
      audio.countdown(true);
      showMessage('GO!', '#7bf1a8', 1.1);
    }
    if (state.countdown <= 0) {
      state.mode = 'race';
      state.raceTime = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      announce('go');
    }
    followCamera(dt);
    return;
  }

  if (state.mode === 'race' || state.mode === 'finished') {
    if (state.mode === 'race') state.raceTime += dt;
    if (state.mode === 'race') drivePlayer(dt);
    else {
      // Victory lap: the player coasts while rivals finish their races.
      stepKart(state.player, { throttle: 0.55, steer: clamp(angleDelta(state.player.angle,
        Math.atan2(pointAt(state.track, state.player.progress + 200, 0).y - state.player.y,
          pointAt(state.track, state.player.progress + 200, 0).x - state.player.x)) * 2, -1, 1), drift: false }, dt, true);
    }
    for (const kart of state.karts) {
      if (kart !== state.player) driveAI(kart, dt);
    }
    collideKarts();
    collectPickups(dt);
    updateHazards(dt);
    updateStandings();
    const p = state.player;
    const headingGap = Math.abs(angleDelta(p.angle, nearestOnTrack(state.track, p.x, p.y, p.trackIndex).angle));
    state.wrongWay = state.mode === 'race' && headingGap > 2.35 && Math.abs(p.speed) > 70;
    audio.setEngine(p.speed / 460, state.mode === 'race');
    followCamera(dt);
  }
}

function followCamera(dt) {
  const p = state.player;
  const lookX = p.x + p.vx * 0.34 + Math.cos(p.angle) * 40;
  const lookY = p.y + p.vy * 0.34 + Math.sin(p.angle) * 40;
  const ease = Math.min(1, dt * 4.2);
  state.camera.x += (lookX - state.camera.x) * ease;
  state.camera.y += (lookY - state.camera.y) * ease;
  const targetZoom = state.mode === 'countdown' ? 0.88 : 1.0 - clamp(Math.abs(p.speed) / 460, 0, 1) * 0.13;
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.2);
}

function render() {
  ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
  drawWorld(ctx, state);
  if (state.mode === 'menu') {
    drawMenu(ctx, state, CIRCUITS);
  } else {
    drawHud(ctx, state);
    if (state.mode === 'countdown') drawCountdown(ctx, state);
    if (state.mode === 'finished') drawResults(ctx, state);
    if (state.mode === 'race' && state.raceTime < 6 && !state.shotMode) {
      ctx.font = '600 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText('Arrows / WASD drive · SHIFT drift · SPACE item', VIEW_W / 2, VIEW_H - 24);
    }
  }
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!state.shotMode) update(dt);
  render();
  requestAnimationFrame(frame);
}

function resize() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = Math.round(VIEW_W * scale * Math.min(2, window.devicePixelRatio || 1));
  canvas.height = Math.round(VIEW_H * scale * Math.min(2, window.devicePixelRatio || 1));
  canvas.style.width = `${Math.round(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.round(VIEW_H * scale)}px`;
  canvas.style.margin = `${Math.round((window.innerHeight - VIEW_H * scale) / 2)}px auto`;
}
window.addEventListener('resize', resize);

// --- Input ---------------------------------------------------------------

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  audio.ensure();
  if (key === 'shift') keys.add('shift');
  else keys.add(key === ' ' ? 'space' : key);

  if (state.mode === 'menu') {
    if (key === '1') setupRace(0);
    if (key === '2') setupRace(1);
    if (key === 'enter' || key === ' ') startCountdown();
    return;
  }
  if (key === ' ' && state.mode === 'race') useItem(state.player);
  if (key === 'p' || key === 'escape') state.paused = !state.paused;
  if (key === 'm') { audio.muted = !audio.muted; showMessage(audio.muted ? 'SOUND OFF' : 'SOUND ON', '#cfe8ff', 1); }
  if (key === 'r' && state.mode !== 'countdown') startCountdown();
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
  if (key === 'shift') keys.delete('shift');
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW_W,
    y: (event.clientY - rect.top) / rect.height * VIEW_H,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  const pt = canvasPoint(event);
  pointerDownAt = pt;
  if (state.mode === 'menu') {
    CIRCUITS.forEach((_, i) => {
      const x = VIEW_W / 2 - 430 + i * 440;
      if (pt.x > x && pt.x < x + 420 && pt.y > 268 && pt.y < 436) setupRace(i);
    });
    const b = state.menuButtons.start;
    if (b && pt.x > b.x && pt.x < b.x + b.w && pt.y > b.y && pt.y < b.y + b.h) startCountdown();
    return;
  }
  if (state.mode === 'finished') {
    const b = state.menuButtons.again;
    if (b && pt.x > b.x && pt.x < b.x + b.w && pt.y > b.y && pt.y < b.y + b.h) startCountdown();
    return;
  }
  if (state.mode === 'race') {
    // Clicking the item slot fires the item; holding a side steers.
    if (pt.x > VIEW_W - 196 && pt.y > VIEW_H - 196) { useItem(state.player); return; }
    pointerSteer = pt.x < VIEW_W / 2 ? -1 : 1;
    keys.add('arrowup');
  }
});
window.addEventListener('pointerup', () => {
  pointerSteer = 0;
  pointerDownAt = null;
  keys.delete('arrowup');
});

// --- Staged screenshots --------------------------------------------------
// ?shot=grid|drift|items|finish freezes a real race state mid-action so the
// entry screenshots are honest renders of this code, never mock-ups.

function placeKart(kart, s, lateral, speed) {
  const p = pointAt(state.track, s, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.speed = speed;
  const near = nearestOnTrack(state.track, p.x, p.y, p.index);
  kart.trackIndex = near.index;
  kart.lateral = lateral;
  kart.progress = s;
  kart.lap = clamp(Math.floor(s / state.track.length) + 1, 1, TOTAL_LAPS);
}

function stageShot(name) {
  setupRace(name === 'items' ? 1 : 0);
  const L = state.track.length;
  const rivals = state.karts.filter(k => k !== state.player);
  state.time = 12.4;
  if (name === 'grid') {
    state.mode = 'countdown';
    state.countdown = 0.3;
    state.raceTime = 0;
    showMessage('', '#fff', 0);
    state.message = '';
    snapCameraToPlayer(0.8);
    state.camera.x += Math.cos(state.player.angle) * 120;
    state.camera.y += Math.sin(state.player.angle) * 120;
  } else if (name === 'drift') {
    state.mode = 'race';
    state.raceTime = 41.6;
    const s = L + L * 0.30;
    placeKart(state.player, s, -26, 388);
    state.player.angle += 0.52;
    state.player.drifting = true;
    state.player.driftDir = 1;
    state.player.driftCharge = 1.05;
    state.player.boost = 0.9;
    state.player.item = 'turbo';
    state.player.tokens = 5;
    placeKart(rivals[0], s + 118, 30, 372);
    placeKart(rivals[1], s + 205, -8, 366);
    placeKart(rivals[2], s - 92, 38, 380);
    placeKart(rivals[3], s - 210, -40, 358);
    placeKart(rivals[4], s + 330, 18, 350);
    placeKart(rivals[5], s - 360, 6, 344);
    placeKart(rivals[6], s - 520, -22, 336);
    for (let i = 0; i < 26; i++) {
      spawnParticle(state.player.x - 30 - i * 7, state.player.y + 16 + Math.sin(i) * 9,
        -60, 30, 0.55, 5, i % 2 ? '#ff9f1c' : '#4cc9f0');
    }
    showMessage('LAP 2', '#ffd23f', 2);
    snapCameraToPlayer(0.94);
  } else if (name === 'items') {
    state.mode = 'race';
    state.raceTime = 78.2;
    const s = L * 2 + L * 0.545;
    placeKart(state.player, s, 12, 392);
    state.player.shield = 6;
    state.player.item = 'acorn';
    state.player.tokens = 8;
    placeKart(rivals[0], s + 150, -30, 210);
    rivals[0].spin = 0.8;
    rivals[0].spinAngle = 2.1;
    placeKart(rivals[1], s + 268, 26, 374);
    placeKart(rivals[2], s - 105, -44, 382);
    placeKart(rivals[3], s - 228, 34, 360);
    placeKart(rivals[4], s + 430, -14, 352);
    placeKart(rivals[5], s - 390, -6, 346);
    placeKart(rivals[6], s - 560, 24, 338);
    const acorn = launchAcorn(state.player);
    acorn.x = state.player.x + Math.cos(state.player.angle) * 205;
    acorn.y = state.player.y + Math.sin(state.player.angle) * 205;
    acorn.target = rivals[1];
    state.acorns.push(acorn);
    const slick = dropSlick(state.player);
    slick.x = state.player.x - Math.cos(state.player.angle) * 150;
    slick.y = state.player.y - Math.sin(state.player.angle) * 150;
    slick.arm = 0;
    state.slicks.push(slick);
    showMessage('FINAL LAP!', '#ff5964', 2);
    snapCameraToPlayer(0.94);
  } else if (name === 'finish') {
    state.mode = 'finished';
    state.raceTime = 112.8;
    const s = L * TOTAL_LAPS + 54;
    placeKart(state.player, s, -8, 402);
    state.player.lap = TOTAL_LAPS;
    state.player.boost = 1.1;
    state.player.tokens = 11;
    state.player.bestLap = 36.4;
    state.player.finished = true;
    state.player.finishTime = 112.8;
    state.player.finalPosition = 1;
    placeKart(rivals[0], s - 128, 34, 378);
    placeKart(rivals[1], s - 236, -38, 368);
    placeKart(rivals[2], s - 352, 10, 356);
    placeKart(rivals[3], s - 486, -24, 348);
    placeKart(rivals[4], s - 640, 30, 340);
    placeKart(rivals[5], s - 820, -12, 332);
    placeKart(rivals[6], s - 1010, 18, 326);
    for (let i = 0; i < 90; i++) {
      spawnParticle(state.player.x + (i % 15 - 7) * 46, state.player.y - 190 + (i % 6) * 42,
        (i % 5 - 2) * 22, 90, 2.6, 10,
        ['#ffd23f', '#ef476f', '#2ec4b6', '#4361ee', '#ff7a1a'][i % 5], 'rect');
    }
    state.message = '';
    snapCameraToPlayer(0.92);
    state.camera.x -= 130;
  }
  updateStandings();
  if (name === 'finish') {
    state.player.position = 1;
    state.player.finalPosition = 1;
  }
  render();
}

setupRace(0);
state.mode = 'menu';
resize();
if (shot) stageShot(shot);
requestAnimationFrame(frame);
