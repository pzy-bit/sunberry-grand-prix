// Heads-up display and screens: lap counter, race position, standings,
// minimap, item slot, speedometer, menus and the results board.

import { ITEMS, TOTAL_LAPS, VIEW_W, VIEW_H, formatTime } from './config.js';

function panel(ctx, x, y, w, h, r = 16, alpha = 0.72) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = `rgba(14,22,30,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, state) {
  const player = state.player;
  // Lap counter and position: the two numbers a kart racer lives by.
  panel(ctx, 22, 20, 252, 104);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 42, 52, 40, '#ffd23f');
  text(ctx, `POS ${player.position}/8`, 42, 96, 30, '#fff');
  text(ctx, formatTime(state.raceTime), 262, 96, 21, '#cfe8ff', 'right', 700);

  drawStandings(ctx, state);
  if (state.mode !== 'finished') {
    drawMinimap(ctx, state);
    drawItemSlot(ctx, state);
  }
  drawSpeedometer(ctx, state);
  drawDriftMeter(ctx, state);

  if (state.message && state.time < state.messageUntil) {
    const scale = 1 + Math.min(0.3, Math.max(0, state.messageUntil - state.time - 1.6) * 0.35);
    ctx.save();
    ctx.translate(VIEW_W / 2, 150);
    ctx.scale(scale, scale);
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(20,26,34,0.85)';
    ctx.strokeText(state.message, 0, 0);
    ctx.fillStyle = state.messageColour || '#ffd23f';
    ctx.fillText(state.message, 0, 0);
    ctx.restore();
  }
  if (state.wrongWay) {
    text(ctx, '⚠ WRONG WAY — turn around!', VIEW_W / 2, 228, 30, '#ff5964', 'center', 900);
  }
  if (state.paused) {
    ctx.fillStyle = 'rgba(8,14,20,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 30, 58, '#fff', 'center', 900);
    text(ctx, 'P or Esc to resume · R to restart the race', VIEW_W / 2, VIEW_H / 2 + 24, 22, '#cfe8ff', 'center', 600);
  }
}

function drawStandings(ctx, state) {
  const order = state.standings;
  panel(ctx, 22, 140, 196, 34 + order.length * 27, 14, 0.58);
  text(ctx, 'STANDINGS', 38, 160, 15, '#9fd8ff', 'left', 800);
  order.forEach((kart, i) => {
    const y = 188 + i * 27;
    const isPlayer = kart === state.player;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.28)';
      ctx.beginPath(); ctx.roundRect(30, y - 12, 180, 24, 8); ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(48, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, `${i + 1}. ${kart.racer.name}`, 64, y + 1, 16, isPlayer ? '#ffd23f' : '#fff', 'left', isPlayer ? 900 : 700);
    const lapNote = kart.finished ? 'FIN' : `L${Math.min(kart.lap, TOTAL_LAPS)}`;
    text(ctx, lapNote, 202, y + 1, 13, '#b9d6ea', 'right', 700);
  });
}

function drawMinimap(ctx, state) {
  const w = 218, h = 168, x = VIEW_W - w - 22, y = 20;
  panel(ctx, x, y, w, h, 16, 0.62);
  const samples = state.track.samples;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const s of samples) {
    if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y;
  }
  const scale = Math.min((w - 30) / (maxX - minX), (h - 30) / (maxY - minY));
  const ox = x + w / 2 - (minX + maxX) / 2 * scale;
  const oy = y + h / 2 - (minY + maxY) / 2 * scale;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const px = ox + s.x * scale, py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3d4451';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Finish tick on the minimap.
  const f = samples[0];
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(ox + f.x * scale - 2, oy + f.y * scale - 7, 4, 14);
  for (const kart of state.karts) {
    const isPlayer = kart === state.player;
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  text(ctx, state.track.circuit.name.toUpperCase(), x + w / 2, y + h - 14, 12, '#9fd8ff', 'center', 800);
}

function drawItemSlot(ctx, state) {
  const player = state.player;
  const x = VIEW_W - 196, y = VIEW_H - 196, size = 118;
  panel(ctx, x, y, size, size, 20, 0.78);
  text(ctx, 'ITEM', x + size / 2, y + 20, 14, '#9fd8ff', 'center', 800);
  if (player.itemRolling > 0) {
    const keys = Object.keys(ITEMS);
    const key = keys[Math.floor(state.time * 14) % keys.length];
    text(ctx, ITEMS[key].icon, x + size / 2, y + 62, 52, ITEMS[key].colour, 'center', 900);
    text(ctx, 'rolling…', x + size / 2, y + 98, 14, '#cfe8ff', 'center', 700);
  } else if (player.item) {
    const item = ITEMS[player.item];
    const bob = Math.sin(state.time * 4) * 3;
    text(ctx, item.icon, x + size / 2, y + 58 + bob, 54, item.colour, 'center', 900);
    text(ctx, item.label, x + size / 2, y + 92, 15, '#fff', 'center', 800);
    text(ctx, 'SPACE', x + size / 2, y + 108, 11, '#ffd23f', 'center', 800);
  } else {
    text(ctx, '?', x + size / 2, y + 60, 48, 'rgba(255,255,255,0.35)', 'center', 900);
    text(ctx, 'grab a ? box', x + size / 2, y + 98, 14, '#cfe8ff', 'center', 600);
  }
  // Sun tokens collected this race.
  text(ctx, `☀ ${player.tokens}`, x + size / 2, y - 22, 22, '#ffd23f', 'center', 900);
}

function drawSpeedometer(ctx, state) {
  const player = state.player;
  const cx = 112, cy = VIEW_H - 104, r = 76;
  panel(ctx, cx - 92, cy - 92, 184, 184, 24, 0.62);
  const ratio = Math.min(1, Math.abs(player.speed) / 460);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(cx, cy, r - 14, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
  ctx.strokeStyle = player.boost > 0 ? '#ff9f1c' : '#2ec4b6';
  ctx.beginPath(); ctx.arc(cx, cy, r - 14, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * ratio)); ctx.stroke();
  const kmh = Math.round(Math.abs(player.speed) * 0.32);
  text(ctx, `${kmh}`, cx, cy - 6, 46, '#fff', 'center', 900);
  text(ctx, 'km/h', cx, cy + 30, 16, '#9fd8ff', 'center', 700);
  if (player.boost > 0) text(ctx, 'TURBO!', cx, cy + 58, 19, '#ff9f1c', 'center', 900);
}

function drawDriftMeter(ctx, state) {
  const player = state.player;
  if (player.driftCharge <= 0.02 && !player.drifting) return;
  const w = 260, x = VIEW_W / 2 - w / 2, y = VIEW_H - 56;
  panel(ctx, x, y, w, 34, 12, 0.66);
  const tier = player.driftCharge >= 1 ? '#ff9f1c' : player.driftCharge >= 0.55 ? '#4cc9f0' : '#b8c6ff';
  ctx.fillStyle = tier;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 7, (w - 12) * Math.min(1, player.driftCharge), 20, 8);
  ctx.fill();
  text(ctx, player.driftCharge >= 1 ? 'RELEASE FOR TURBO!' : 'DRIFT CHARGE', VIEW_W / 2, y + 17, 14, '#14202b', 'center', 900);
}

export function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  const label = state.countdown > 0.35 ? `${Math.min(3, n)}` : 'GO!';
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2 - 150);
  const frac = state.countdown - Math.floor(state.countdown);
  const scale = state.countdown > 0.35 ? 1 + frac * 0.25 : 1.25;
  ctx.scale(scale, scale);
  ctx.font = '900 128px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(20,26,34,0.9)';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = label === 'GO!' ? '#7bf1a8' : '#ffd23f';
  ctx.fillText(label, 0, 0);
  ctx.restore();
  // Start lights.
  const lit = state.countdown > 2.35 ? 1 : state.countdown > 1.35 ? 2 : state.countdown > 0.35 ? 3 : 0;
  panel(ctx, VIEW_W / 2 - 92, 64, 184, 58, 16, 0.8);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = state.countdown <= 0.35 ? '#2ee66b' : i < lit ? '#ff3b30' : 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 52 + i * 52, 93, 19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  }
}

export function drawMenu(ctx, state, circuits) {
  ctx.fillStyle = 'rgba(10,20,16,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'SUNBERRY', VIEW_W / 2, 96, 84, '#ffd23f', 'center', 900);
  text(ctx, 'GRAND PRIX', VIEW_W / 2, 166, 84, '#fff', 'center', 900);
  text(ctx, 'Eight karts · three laps · item boxes · one very cross acorn', VIEW_W / 2, 222, 22, '#eaffea', 'center', 600);

  circuits.forEach((circuit, i) => {
    const x = VIEW_W / 2 - 430 + i * 440, y = 268, w = 420, h = 168;
    const chosen = state.circuitIndex === i;
    panel(ctx, x, y, w, h, 22, chosen ? 0.88 : 0.6);
    if (chosen) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.stroke();
    }
    text(ctx, `${i + 1} · ${circuit.name}`, x + w / 2, y + 42, 30, chosen ? '#ffd23f' : '#fff', 'center', 900);
    wrapText(ctx, circuit.tag, x + w / 2, y + 84, w - 56, 20, '#d7f0ff');
    text(ctx, chosen ? '● selected' : 'click to select', x + w / 2, y + h - 28, 16, chosen ? '#7bf1a8' : '#9fd8ff', 'center', 700);
  });

  // Start button (also Enter / Space).
  const bx = VIEW_W / 2 - 170, by = 478, bw = 340, bh = 72;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 20); ctx.fill();
  ctx.strokeStyle = '#ffe8b3'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '🏁 START RACE', VIEW_W / 2, by + bh / 2 + 2, 34, '#fff', 'center', 900);
  state.menuButtons = { start: { x: bx, y: by, w: bw, h: bh } };

  panel(ctx, VIEW_W / 2 - 470, 574, 940, 104, 18, 0.66);
  text(ctx, 'Drive: ↑↓←→ or WASD   ·   Drift: hold SHIFT through corners, release for turbo', VIEW_W / 2, 604, 21, '#fff', 'center', 700);
  text(ctx, 'Use item: SPACE   ·   Pause: P   ·   Restart: R   ·   Sound: M   ·   Mouse: hold a side to steer, click the item slot', VIEW_W / 2, 638, 19, '#cfe8ff', 'center', 600);
}

function wrapText(ctx, str, cx, y, maxWidth, size, colour) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, cx, y + i * (size + 6), size, colour, 'center', 600));
}

export function drawResults(ctx, state) {
  const player = state.player;
  const place = player.finalPosition || player.position;
  const headline = place === 1 ? '🏆 YOU WIN!' : place <= 3 ? `PODIUM — ${ordinal(place)}!` : `FINISHED ${ordinal(place)}`;
  const x = VIEW_W - 452, y = 120, w = 412;
  const h = 120 + state.standings.length * 40 + 64;
  panel(ctx, x, y, w, h, 24, 0.88);
  text(ctx, headline, x + w / 2, y + 48, 40, place === 1 ? '#ffd23f' : '#fff', 'center', 900);
  text(ctx, `Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)} · ☀ ${player.tokens}`, x + w / 2, y + 88, 17, '#cfe8ff', 'center', 600);
  state.standings.forEach((kart, i) => {
    const ry = y + 128 + i * 40;
    const isPlayer = kart === player;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.3)';
      ctx.beginPath(); ctx.roundRect(x + 16, ry - 17, w - 32, 34, 10); ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 44, ry, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `${i + 1}. ${kart.racer.driver}`, x + 68, ry + 1, 21, isPlayer ? '#ffd23f' : '#fff', 'left', isPlayer ? 900 : 700);
    const note = kart.finishTime ? formatTime(kart.finishTime) : `lap ${Math.min(kart.lap, TOTAL_LAPS)}`;
    text(ctx, note, x + w - 28, ry + 1, 18, '#b9d6ea', 'right', 700);
  });
  const by = y + h - 54;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath(); ctx.roundRect(x + 66, by - 24, w - 132, 48, 14); ctx.fill();
  text(ctx, 'RACE AGAIN (R)', x + w / 2, by + 1, 22, '#fff', 'center', 900);
  state.menuButtons = { again: { x: x + 66, y: by - 24, w: w - 132, h: 48 } };
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}
