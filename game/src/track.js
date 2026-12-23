// Circuit geometry: a closed Catmull-Rom centreline sampled into arc-length
// points. Racing progress, off-track checks, AI steering and the minimap all
// read from these samples, so they can never disagree about where the road is.

import { TRACK_HALF, seededRandom } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const TRACK_SCALE = 2.05;  // control points are authored compact, raced large

export function buildTrack(circuit) {
  const pts = circuit.points.map(([x, y]) => [x * TRACK_SCALE, y * TRACK_SCALE]);
  const raw = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      raw.push(catmull(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const [px, py] = raw[(i - 1 + raw.length) % raw.length];
    if (i > 0) length += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    samples.push({
      x, y, s: length,
      angle: Math.atan2(ny - py, nx - px),
      // Signed curvature from the heading change across this sample; the AI
      // brakes for it and the racing line leans into it.
      curve: 0,
    });
  }
  length += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  for (let i = 0; i < samples.length; i++) {
    const a = samples[(i - 6 + samples.length) % samples.length].angle;
    const b = samples[(i + 6) % samples.length].angle;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;
  }
  const track = { circuit, samples, length, decor: [], pads: [], mud: [], tokens: [] };
  placeFeatures(track);
  placeDecor(track);
  return track;
}

// World position at arc length s (wrapping) and lateral offset from centre.
export function pointAt(track, s, lateral = 0) {
  const n = track.samples.length;
  const wrapped = ((s % track.length) + track.length) % track.length;
  // Binary search the sample whose arc length brackets the target.
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % n];
  const segLen = ((b.s - a.s) + track.length) % track.length || 1;
  const t = Math.min(1, (wrapped - a.s) / segLen);
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const angle = a.angle + shortestTurn(a.angle, b.angle) * t;
  return {
    x: x + Math.cos(angle + Math.PI / 2) * lateral,
    y: y + Math.sin(angle + Math.PI / 2) * lateral,
    angle, index: lo, curve: a.curve,
  };
}

function shortestTurn(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Nearest centreline sample to (x, y), searching a window around the kart's
// last known index so progress unwraps cleanly lap after lap.
export function nearestOnTrack(track, x, y, hintIndex) {
  const n = track.samples.length;
  let best = hintIndex, bestD = Infinity;
  for (let k = -90; k <= 90; k++) {
    const i = ((hintIndex + k) % n + n) % n;
    const dx = x - track.samples[i].x, dy = y - track.samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const smp = track.samples[best];
  const dx = x - smp.x, dy = y - smp.y;
  const lateral = dx * Math.cos(smp.angle + Math.PI / 2) + dy * Math.sin(smp.angle + Math.PI / 2);
  return { index: best, s: smp.s, lateral, dist: Math.sqrt(bestD), angle: smp.angle, curve: smp.curve };
}

export function isOnRoad(near) {
  return Math.abs(near.lateral) <= TRACK_HALF + 6;
}

// Boost pads, mud patches and sun-token lines sit at fixed fractions of the
// lap: learnable racing lines, not random hazards.
function placeFeatures(track) {
  const L = track.length;
  const padSpots = [0.155, 0.315, 0.52, 0.705, 0.885];
  track.pads = padSpots.map((f, i) => {
    const p = pointAt(track, f * L, i % 2 ? -34 : 30);
    return { ...p, s: f * L, lateral: i % 2 ? -34 : 30, cool: 0 };
  });
  const mudSpots = [0.24, 0.61, 0.79];
  track.mud = mudSpots.map((f, i) => {
    const p = pointAt(track, f * L, i % 2 ? 52 : -54);
    return { x: p.x, y: p.y, r: 58 };
  });
  track.tokens = [];
  for (const f of [0.06, 0.42, 0.66, 0.95]) {
    for (let k = 0; k < 5; k++) {
      const p = pointAt(track, f * L + k * 44, Math.sin(k * 1.1) * 34);
      track.tokens.push({ x: p.x, y: p.y, taken: false, phase: k * 0.7 });
    }
  }
}

// Trees, tents, flags and ponds scattered off the asphalt with a fixed seed.
function placeDecor(track) {
  const rand = seededRandom(track.circuit.id === 'sunberry' ? 20261223 : 777001);
  const clearOfRoad = (x, y, margin) => {
    for (let i = 0; i < track.samples.length; i += 6) {
      const dx = x - track.samples[i].x, dy = y - track.samples[i].y;
      if (dx * dx + dy * dy < margin * margin) return false;
    }
    return true;
  };
  let guard = 0;
  while (track.decor.length < 300 && guard++ < 9000) {
    const x = -2150 + rand() * 4300;
    const y = -1680 + rand() * 3360;
    const kindRoll = rand();
    const kind = kindRoll < 0.62 ? 'tree' : kindRoll < 0.74 ? 'pine' : kindRoll < 0.84 ? 'flowers' : kindRoll < 0.93 ? 'tent' : 'rock';
    if (!clearOfRoad(x, y, kind === 'tent' ? 190 : 128)) continue;
    track.decor.push({ kind, x, y, scale: 0.75 + rand() * 0.8, hue: rand(), phase: rand() * Math.PI * 2 });
  }
  // A pond in the infield and bunting poles flanking the start straight.
  const pond = pointAt(track, track.length * 0.47, 0);
  track.pond = { x: pond.x * 0.25, y: pond.y * 0.25, rx: 340, ry: 200 };
  track.poles = [];
  for (let k = -2; k <= 4; k++) {
    for (const side of [-1, 1]) {
      const p = pointAt(track, k * 130, side * (TRACK_HALF + 42));
      track.poles.push({ x: p.x, y: p.y, side, row: k });
    }
  }
}
