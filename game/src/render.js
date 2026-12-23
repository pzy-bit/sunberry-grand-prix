// World rendering: the circuit, scenery, item boxes and the karts themselves.
// Everything is drawn with canvas paths at render time; there are no image
// assets, so the whole game ships as plain text files.

import { TRACK_HALF, VIEW_W, VIEW_H } from './config.js';
import { pointAt } from './track.js';

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawWorld(ctx, state) {
  const { track, camera, time } = state;
  const pal = track.circuit.palette;
  ctx.fillStyle = pal.grassA;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  drawGroundStripes(ctx, state);
  drawPond(ctx, state);
  drawDecor(ctx, state, false);
  drawRoad(ctx, state);
  drawStartLine(ctx, state);
  drawBoostPads(ctx, state);
  drawMud(ctx, state);
  drawTokens(ctx, state);
  drawSlicks(ctx, state);
  drawItemBoxes(ctx, state);
  drawParticles(ctx, state);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time, kart === state.player);
  drawAcorns(ctx, state);
  drawDecor(ctx, state, true);
  drawBunting(ctx, state);
  ctx.restore();

  if (pal.night) drawLanternGlow(ctx, state);
}

function visible(state, x, y, margin = 160) {
  const hw = VIEW_W / state.camera.zoom / 2 + margin;
  const hh = VIEW_H / state.camera.zoom / 2 + margin;
  return Math.abs(x - state.camera.x) < hw && Math.abs(y - state.camera.y) < hh;
}

function drawGroundStripes(ctx, state) {
  const pal = state.track.circuit.palette;
  const { camera } = state;
  ctx.fillStyle = pal.grassB;
  const stripe = 150;
  const x0 = Math.floor((camera.x - 900) / stripe) * stripe;
  for (let x = x0; x < camera.x + 900; x += stripe * 2) {
    ctx.fillRect(x, camera.y - 700, stripe, 1400);
  }
}

function drawPond(ctx, state) {
  const { track } = state;
  const pal = track.circuit.palette;
  const p = track.pond;
  if (!visible(state, p.x, p.y, 320)) return;
  ctx.fillStyle = pal.sand;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx + 22, p.ry + 18, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.water;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const wob = Math.sin(state.time * 1.4 + i * 1.7) * 8;
    ctx.beginPath();
    ctx.ellipse(p.x - 60 + i * 42, p.y - 26 + i * 18, 34 + wob, 9, 0.3, 0.2, Math.PI - 0.4);
    ctx.stroke();
  }
}

function roadPath(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function drawRoad(ctx, state) {
  const { track } = state;
  const pal = track.circuit.palette;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Painted edge, then red kerb dashes over it, then the asphalt itself.
  roadPath(ctx, track);
  ctx.strokeStyle = pal.asphaltEdge;
  ctx.lineWidth = TRACK_HALF * 2 + 18;
  ctx.stroke();
  roadPath(ctx, track);
  ctx.strokeStyle = pal.kerb;
  ctx.lineWidth = TRACK_HALF * 2 + 18;
  ctx.setLineDash([42, 42]);
  ctx.stroke();
  ctx.setLineDash([]);
  roadPath(ctx, track);
  ctx.strokeStyle = pal.asphalt;
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.stroke();
  // Worn racing line and centre dashes.
  roadPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 74;
  ctx.stroke();
  roadPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Grid slots painted behind the start line.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    for (const side of [-1, 1]) {
      const p = pointAt(track, -46 - row * 58, side * 36);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.strokeRect(-26, -17, 52, 34);
      ctx.restore();
    }
  }
}

function drawStartLine(ctx, state) {
  const p = pointAt(state.track, 0, 0);
  if (!visible(state, p.x, p.y, 260)) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cell = 16;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14181f' : '#ffffff';
      ctx.fillRect(-cell + r * cell, -TRACK_HALF + c * (TRACK_HALF * 2 / 10), cell, TRACK_HALF * 2 / 10);
    }
  }
  // Gantry posts and the chequered banner over the finish.
  ctx.fillStyle = '#26303d';
  ctx.fillRect(-7, -TRACK_HALF - 46, 14, 46);
  ctx.fillRect(-7, TRACK_HALF, 14, 46);
  ctx.fillStyle = state.track.circuit.palette.banner;
  rounded(ctx, -30, -TRACK_HALF - 58, 60, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#1c2430';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 0, -TRACK_HALF - 44);
  ctx.restore();
}

function drawBoostPads(ctx, state) {
  for (const pad of state.track.pads) {
    if (!visible(state, pad.x, pad.y)) continue;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(state.time * 6) * 0.25;
    ctx.fillStyle = `rgba(255,170,0,${0.32 * pulse})`;
    rounded(ctx, -34, -30, 68, 60, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const x = -24 + i * 20;
      ctx.moveTo(x, -22); ctx.lineTo(x + 16, 0); ctx.lineTo(x, 22); ctx.lineTo(x + 7, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawMud(ctx, state) {
  for (const mud of state.track.mud) {
    if (!visible(state, mud.x, mud.y)) continue;
    ctx.fillStyle = 'rgba(96,64,32,0.85)';
    ctx.beginPath(); ctx.ellipse(mud.x, mud.y, mud.r, mud.r * 0.72, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(140,96,48,0.8)';
    ctx.beginPath(); ctx.ellipse(mud.x - 14, mud.y - 8, mud.r * 0.55, mud.r * 0.36, 0.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTokens(ctx, state) {
  for (const token of state.track.tokens) {
    if (token.taken || !visible(state, token.x, token.y, 80)) continue;
    const bob = Math.sin(state.time * 3 + token.phase) * 3;
    ctx.save();
    ctx.translate(token.x, token.y + bob);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#c98a00';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ff9f1c';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + state.time * 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSlicks(ctx, state) {
  for (const slick of state.slicks) {
    if (!visible(state, slick.x, slick.y, 90)) continue;
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(131,56,236,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 21, slick.phase, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(199,125,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-8, -5, 13, 8, slick.phase, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 6, 4);
    ctx.restore();
  }
}

function drawItemBoxes(ctx, state) {
  for (const box of state.boxes) {
    if (box.respawn > 0 || !visible(state, box.x, box.y, 90)) continue;
    const bob = Math.sin(state.time * 3.2 + box.phase) * 4;
    const tilt = Math.sin(state.time * 2.1 + box.phase) * 0.16;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 26 - bob, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(-20, -20, 20, 20);
    grad.addColorStop(0, '#ffe66d');
    grad.addColorStop(0.55, '#ffb703');
    grad.addColorStop(1, '#fb8500');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fff7e0';
    ctx.lineWidth = 3;
    rounded(ctx, -21, -21, 42, 42, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a3b00';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawAcorns(ctx, state) {
  for (const acorn of state.acorns) {
    ctx.save();
    ctx.translate(acorn.x, acorn.y);
    ctx.rotate(Math.atan2(acorn.vy, acorn.vx));
    ctx.fillStyle = 'rgba(255,210,63,0.5)';
    ctx.beginPath(); ctx.ellipse(-22, 0, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a9713a';
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6f4518';
    ctx.beginPath(); ctx.ellipse(8, 0, 8, 12, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.strokeStyle = '#4c2c0c';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.quadraticCurveTo(22, -7, 27, -6); ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.colour;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * alpha + 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawKart(ctx, kart, time, isPlayer) {
  const racer = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow stays put while the kart hops over bumps and boosts.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 7, 30, 19, 0, 0, Math.PI * 2); ctx.fill();
  const hop = kart.boost > 0 ? Math.sin(time * 26 + kart.seed) * 1.6 : 0;
  ctx.translate(0, hop);
  ctx.rotate(kart.angle + (kart.spin > 0 ? kart.spinAngle : 0));

  // Boost flames first, under the bodywork.
  if (kart.boost > 0) {
    const flame = 26 + Math.sin(time * 40 + kart.seed) * 9;
    for (const side of [-9, 9]) {
      const grad = ctx.createLinearGradient(-24, side, -24 - flame, side);
      grad.addColorStop(0, '#fff3b0');
      grad.addColorStop(0.45, '#ff9f1c');
      grad.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-22, side - 6); ctx.lineTo(-24 - flame, side); ctx.lineTo(-22, side + 6);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels with pale hubcaps; front pair turns with the steering.
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#161a20';
    rounded(ctx, -10, -6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#d9dee6';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  wheel(17, -19, kart.steerVis * 0.5);
  wheel(17, 19, kart.steerVis * 0.5);
  wheel(-17, -20, 0);
  wheel(-17, 20, 0);
  // Rear wing, body shell and nose cone.
  ctx.fillStyle = racer.trim;
  rounded(ctx, -30, -22, 10, 44, 4); ctx.fill();
  ctx.fillStyle = racer.body;
  rounded(ctx, -24, -17, 46, 34, 12); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -13); ctx.quadraticCurveTo(38, 0, 20, 13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = racer.trim;
  rounded(ctx, -6, -17, 12, 34, 5); ctx.fill();
  // Seat, driver suit and helmet with a dark visor.
  ctx.fillStyle = '#232a35';
  rounded(ctx, -16, -12, 20, 24, 8); ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath(); ctx.arc(-4, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(2, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath(); ctx.arc(2, 0, 10.5, -0.7, 0.7); ctx.lineTo(2, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17202b';
  rounded(ctx, 6, -7, 6, 14, 3); ctx.fill();
  // Steering wheel.
  ctx.strokeStyle = '#11161d';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(13, 0, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  // Bubble Guard shield, drawn unrotated so it reads as a bubble.
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const pulse = 40 + Math.sin(time * 5 + kart.seed) * 3;
    ctx.fillStyle = 'rgba(46,196,182,0.20)';
    ctx.strokeStyle = 'rgba(140,255,240,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-8, -10, 22, Math.PI * 0.9, Math.PI * 1.45); ctx.stroke();
    ctx.restore();
  }
  // Spinning stars: exactly one spin, clearly telegraphed.
  if (kart.spin > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 30);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * (Math.PI * 2 / 3);
      ctx.fillText('★', Math.cos(a) * 18, Math.sin(a) * 6);
    }
    ctx.restore();
  }
  // Name plate; the player gets a bouncing marker arrow instead.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (isPlayer) {
    const bounce = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#7a4d00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -44 + bounce); ctx.lineTo(-11, -62 + bounce); ctx.lineTo(11, -62 + bounce);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.font = 'bold 12px system-ui, sans-serif';
    const w = ctx.measureText(racer.name).width + 14;
    ctx.fillStyle = 'rgba(16,24,32,0.62)';
    rounded(ctx, -w / 2, -52, w, 17, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(racer.name, 0, -43);
  }
  ctx.restore();
}

function drawDecor(ctx, state, foreground) {
  const pal = state.track.circuit.palette;
  for (const d of state.track.decor) {
    const tall = d.kind === 'tree' || d.kind === 'pine' || d.kind === 'tent';
    if (tall !== foreground) continue;
    if (!visible(state, d.x, d.y, 120)) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.scale, d.scale);
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(6, 10, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(-4, -4, 8, 16);
      for (const [ox, oy, r] of [[0, -22, 27], [-20, -8, 20], [20, -8, 21], [0, -2, 23]]) {
        ctx.fillStyle = pal.tree;
        ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.treeTop;
        ctx.beginPath(); ctx.arc(ox - r * 0.28, oy - r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
      }
      if (d.hue > 0.55) {  // sunberries in the branches
        ctx.fillStyle = '#ffb703';
        for (let i = 0; i < 6; i++) {
          const a = d.phase + i * 1.13;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 20, -16 + Math.sin(a) * 15, 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (d.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(5, 12, 24, 10, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 ? pal.treeTop : pal.tree;
        const w = 30 - i * 7, y = 14 - i * 20;
        ctx.beginPath();
        ctx.moveTo(-w, y); ctx.lineTo(0, y - 34); ctx.lineTo(w, y);
        ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'tent') {
      const colours = ['#ef476f', '#ffd23f', '#2ec4b6', '#4361ee'];
      const c = colours[Math.floor(d.hue * 4) % 4];
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.ellipse(4, 16, 46, 15, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#fff7e6' : c;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(-46 + i * 15.4, 16);
        ctx.lineTo(-46 + (i + 1) * 15.4, 16);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#5b4632'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -48); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(18, -43); ctx.lineTo(0, -38); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'flowers') {
      const colours = ['#ff8fab', '#ffd23f', '#ffffff', '#c77dff'];
      for (let i = 0; i < 9; i++) {
        const a = d.phase + i * 2.4;
        ctx.fillStyle = colours[i % 4];
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (8 + (i % 3) * 9), Math.sin(a) * 12, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 13, d.phase, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aebacd';
      ctx.beginPath(); ctx.ellipse(-5, -4, 12, 8, d.phase, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBunting(ctx, state) {
  const poles = state.track.poles;
  const colours = ['#ef476f', '#ffd23f', '#2ec4b6', '#4361ee', '#ff7a1a'];
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  for (let row = 0; row < 7; row++) {
    const left = poles[row * 2], right = poles[row * 2 + 1];
    if (!left || !right || !visible(state, (left.x + right.x) / 2, (left.y + right.y) / 2, 300)) continue;
    ctx.beginPath();
    ctx.moveTo(left.x, left.y - 52);
    ctx.quadraticCurveTo((left.x + right.x) / 2, (left.y + right.y) / 2 - 18, right.x, right.y - 52);
    ctx.stroke();
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const x = (1 - t) * (1 - t) * left.x + 2 * (1 - t) * t * (left.x + right.x) / 2 + t * t * right.x;
      const y = (1 - t) * (1 - t) * (left.y - 52) + 2 * (1 - t) * t * ((left.y + right.y) / 2 - 18) + t * t * (right.y - 52);
      ctx.fillStyle = colours[(i + row) % colours.length];
      ctx.beginPath();
      ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 20);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const pole of poles) {
    if (!visible(state, pole.x, pole.y, 90)) continue;
    ctx.fillStyle = '#5b4632';
    ctx.fillRect(pole.x - 3, pole.y - 54, 6, 54);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(pole.x, pole.y - 58, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLanternGlow(ctx, state) {
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 240, VIEW_W / 2, VIEW_H / 2, 760);
  grad.addColorStop(0, 'rgba(10,16,48,0)');
  grad.addColorStop(1, 'rgba(6,10,36,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
