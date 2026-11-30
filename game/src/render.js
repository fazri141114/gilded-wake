// The Gilded Wake — render.js
// Everything the eye gets: the charted sea with its soundings and rhumb
// lines, the islands and harbours, the ships under sail, the dotted arc of a
// broadside drawn on the water, shot in the air, splashes, and the swell
// rolling under all of it. Canvas 2D, no images, no fonts to fetch.

import { swellHeight } from './world.js';
import { aimArc, ballPos } from './combat.js';
import { clamp } from './random.js';

export const VIEW_W = 960;
export const VIEW_H = 720;

const SEA_DEEP = '#17617d';
const SEA_SHALLOW = '#3d97a8';
const SAND = '#dcc288';
const LAND = '#7d9b52';
const LAND_DARK = '#5d7a3c';
const PARCH = '#e9dcbc';

// World point to screen point, through the camera.
function toScreen(state, x, y) {
  return { x: x - state.cam.x + VIEW_W / 2, y: y - state.cam.y + VIEW_H / 2 };
}

// The sea itself: depth-tinted water, chart grid, soundings, rhumb lines
// between ports, and the pale bands of the swell moving across it.
function drawSea(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, SEA_DEEP);
  g.addColorStop(1, '#0f4c66');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Swell bands: broad, slow light strokes that travel with the wave field.
  ctx.save();
  ctx.globalAlpha = 0.10;
  ctx.strokeStyle = '#bfe8ef';
  ctx.lineWidth = 9;
  for (let i = 0; i < 7; i++) {
    const y = ((i * 131 + state.time * 22) % (VIEW_H + 160)) - 80;
    ctx.beginPath();
    for (let x = -20; x <= VIEW_W + 20; x += 40) {
      const yy = y + Math.sin(x * 0.008 + state.time * 0.9 + i) * 16;
      if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Shallow water glowing around every island in view.
  for (const isl of state.world.islands) {
    const c = toScreen(state, isl.x, isl.y);
    if (c.x < -500 || c.y < -500 || c.x > VIEW_W + 500 || c.y > VIEW_H + 500) continue;
    const rg = ctx.createRadialGradient(c.x, c.y, isl.r * 0.7, c.x, c.y, isl.r * 1.65);
    rg.addColorStop(0, 'rgba(90,180,190,0.55)');
    rg.addColorStop(1, 'rgba(90,180,190,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(c.x, c.y, isl.r * 1.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // The chart grid: faint lines every league, with the draughtsman's ticks.
  ctx.save();
  ctx.strokeStyle = 'rgba(233,220,188,0.13)';
  ctx.lineWidth = 1;
  const step = 220;
  const ox = (-state.cam.x + VIEW_W / 2) % step;
  const oy = (-state.cam.y + VIEW_H / 2) % step;
  for (let x = ox; x < VIEW_W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW_H); ctx.stroke(); }
  for (let y = oy; y < VIEW_H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke(); }
  ctx.restore();

  // Rhumb lines: the dashed sailing routes the chart promises between ports.
  ctx.save();
  ctx.strokeStyle = 'rgba(233,220,188,0.35)';
  ctx.setLineDash([7, 9]);
  ctx.lineWidth = 1.4;
  for (const r of state.world.routes) {
    const a = toScreen(state, r.a.x, r.a.y);
    const b = toScreen(state, r.b.x, r.b.y);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}

// One island: sand shore, green heart, a darker wood, and its depth contour
// rings drawn like a chart's soundings.
function drawIsland(ctx, state, isl) {
  const c = toScreen(state, isl.x, isl.y);
  if (c.x < -480 || c.y < -480 || c.x > VIEW_W + 480 || c.y > VIEW_H + 480) return;
  ctx.save();
  ctx.translate(c.x, c.y);
  const path = (scale) => {
    ctx.beginPath();
    isl.points.forEach((p, i) => {
      const x = (p.x - isl.x) * scale;
      const y = (p.y - isl.y) * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  // Contour rings in the water around the shore.
  ctx.strokeStyle = 'rgba(233,220,188,0.30)';
  ctx.lineWidth = 1.2;
  for (const s of [1.22, 1.45]) { path(s); ctx.stroke(); }
  path(1.06);
  ctx.fillStyle = SAND;
  ctx.fill();
  path(0.94);
  ctx.fillStyle = LAND;
  ctx.fill();
  path(0.55);
  ctx.fillStyle = LAND_DARK;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

// A harbour: an anchor mark, a jetty line to the dock, and the port's name in
// a chart hand.
function drawPort(ctx, state, port) {
  const h = toScreen(state, port.x, port.y);
  if (h.x < -80 || h.y < -80 || h.x > VIEW_W + 80 || h.y > VIEW_H + 80) return;
  const d = toScreen(state, port.dockX, port.dockY);
  ctx.save();
  ctx.strokeStyle = '#5d4630';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(d.x, d.y); ctx.stroke();
  ctx.fillStyle = '#3a2c1c';
  ctx.beginPath(); ctx.arc(d.x, d.y, 4, 0, Math.PI * 2); ctx.fill();
  // The anchor.
  ctx.strokeStyle = PARCH;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(h.x, h.y - 8); ctx.lineTo(h.x, h.y + 7);
  ctx.moveTo(h.x - 6, h.y - 2); ctx.quadraticCurveTo(h.x, h.y + 8, h.x + 6, h.y - 2);
  ctx.moveTo(h.x - 4, h.y - 8); ctx.lineTo(h.x + 4, h.y - 8);
  ctx.stroke();
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,30,40,0.55)';
  ctx.fillText(port.name.toUpperCase(), h.x + 1, h.y - 13);
  ctx.fillStyle = PARCH;
  ctx.fillText(port.name.toUpperCase(), h.x, h.y - 14);
  ctx.restore();
}

// One ship, drawn along her heading: wake first, then hull, masts and sails
// whose size follows the canvas she carries. Hunters fly dark red, traders
// tan, the player cream with a gold flag.
function drawShip(ctx, state, ship) {
  const p = toScreen(state, ship.x, ship.y);
  if (p.x < -120 || p.y < -120 || p.x > VIEW_W + 120 || p.y > VIEW_H + 120) return;
  const lift = swellHeight(ship.x, ship.y, state.time) * 2.2;
  ctx.save();
  ctx.translate(p.x, p.y + lift);
  ctx.rotate(ship.heading);

  const L = ship.kind === 'frigate' ? 66 : ship.kind === 'brig' ? 56 : 44;
  const B = L * 0.30;
  const isPlayer = ship === state.player;
  const palette = isPlayer
    ? { hull: '#6b4226', trim: '#d9a441', sail: '#f5ecd7' }
    : ship.ai && ship.ai.mind === 'hunter'
      ? { hull: '#3c414e', trim: '#8c2f2c', sail: '#c46a5e' }
      : { hull: '#7a5c33', trim: '#a8834f', sail: '#e3d3a4' };

  // Wake: two foam lines astern that widen and fade, longer with speed.
  if (ship.speed > 4 && !ship.sunk) {
    ctx.save();
    ctx.strokeStyle = '#dff3f2';
    ctx.lineWidth = 2;
    for (const sgn of [-1, 1]) {
      ctx.globalAlpha = clamp(ship.speed / 90, 0, 0.30);
      ctx.beginPath();
      ctx.moveTo(-L * 0.38, sgn * B * 0.28);
      ctx.quadraticCurveTo(
        -L * 0.4 - ship.speed * 0.7, sgn * B * 0.62,
        -L * 0.4 - ship.speed * 1.15, sgn * B * 0.95);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (ship.sunk) ctx.globalAlpha = clamp(1 - ship.sinkT / 6, 0.15, 1);
  const heel = ship.sunk ? Math.min(0.5, ship.sinkT * 0.12) : Math.sin(state.time * 1.3 + ship.id) * 0.03;
  ctx.rotate(heel);

  // Hull: a tapered body, pointed at the bow (+x), square at the stern.
  ctx.beginPath();
  ctx.moveTo(L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.3, -B * 0.62, -L * 0.28, -B * 0.55);
  ctx.lineTo(-L * 0.46, -B * 0.4);
  ctx.lineTo(-L * 0.46, B * 0.4);
  ctx.quadraticCurveTo(L * 0.3, B * 0.62, L * 0.52, 0);
  ctx.closePath();
  ctx.fillStyle = ship.flash > 0 ? '#a8502e' : palette.hull;
  ctx.fill();
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Deck line and gun ports.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-L * 0.4, 0); ctx.lineTo(L * 0.42, 0); ctx.stroke();
  ctx.fillStyle = '#1d1409';
  for (let i = 0; i < ship.guns; i++) {
    const gx = -L * 0.3 + i * (L * 0.6 / Math.max(1, ship.guns - 1 || 1));
    ctx.fillRect(gx, -B * 0.52, 3, 2.4);
    ctx.fillRect(gx, B * 0.52 - 2.4, 3, 2.4);
  }

  // Mast tops, drawn in the hull's frame; the sails themselves are drawn in
  // screen space below, the way an old chart draws a ship: canvas standing
  // above the hull line, so a ship under sail reads at a glance.
  const masts = ship.kind === 'frigate' ? [-0.18, 0.08, 0.32] : ship.kind === 'brig' ? [-0.12, 0.22] : [0.05];
  for (const m of masts) {
    ctx.fillStyle = '#2e2013';
    ctx.beginPath(); ctx.arc(L * m, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // The flag at the stern.
  ctx.fillStyle = isPlayer ? '#d9a441' : palette.trim;
  ctx.beginPath();
  ctx.moveTo(-L * 0.46, 0);
  ctx.lineTo(-L * 0.46 - 9, -3.4);
  ctx.lineTo(-L * 0.46, -6.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // The sails, standing above the hull in screen space: for each mast a
  // swelling trapezoid of canvas, its height the ship's sail setting, and a
  // slim jib running to the bow. A furled ship shows bare poles.
  if (!ship.sunk && ship.sail > 0.04) {
    const s = 0.25 + ship.sail * 0.75;
    const cosH = Math.cos(ship.heading);
    const sinH = Math.sin(ship.heading);
    ctx.save();
    if (ship.sunk) ctx.globalAlpha = clamp(1 - ship.sinkT / 6, 0.15, 1);
    for (const m of masts) {
      const bx = p.x + cosH * L * m;
      const by = p.y + lift + sinH * L * m;
      const hgt = (15 + 30 * s) * (L / 56);
      const wBase = 4.6 * (L / 56);
      const wTop = 8.6 * s * (L / 56);
      ctx.beginPath();
      ctx.moveTo(bx - wBase, by);
      ctx.quadraticCurveTo(bx - wTop * 0.7, by - hgt * 0.55, bx - wTop * 0.32, by - hgt);
      ctx.lineTo(bx + wTop * 0.55, by - hgt);
      ctx.quadraticCurveTo(bx + wTop * 0.8, by - hgt * 0.5, bx + wBase, by);
      ctx.closePath();
      ctx.fillStyle = palette.sail;
      ctx.globalAlpha = 0.96;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(90,70,40,0.55)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // The yard lines across the canvas.
      ctx.strokeStyle = 'rgba(90,70,40,0.30)';
      ctx.beginPath();
      ctx.moveTo(bx - wTop * 0.28, by - hgt * 0.97);
      ctx.lineTo(bx + wTop * 0.5, by - hgt * 0.97);
      ctx.stroke();
    }
    // The jib: a triangle from the foremost masthead to the bow.
    const fm = masts[masts.length - 1];
    const mx = p.x + cosH * L * fm;
    const my = p.y + lift + sinH * L * fm - (15 + 30 * s) * (L / 56);
    const bowX = p.x + cosH * L * 0.52;
    const bowY = p.y + lift + sinH * L * 0.52;
    ctx.beginPath();
    ctx.moveTo(mx, my + 3);
    ctx.lineTo(bowX, bowY);
    ctx.lineTo(mx + 7 * s, my + 9);
    ctx.closePath();
    ctx.fillStyle = palette.sail;
    ctx.globalAlpha = 0.9;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // Name and health over enemies, and a ring under the player.
  if (isPlayer) {
    ctx.save();
    ctx.strokeStyle = 'rgba(217,164,65,0.8)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y + lift, 40, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  } else if (!ship.sunk) {
    ctx.save();
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(233,220,188,0.9)';
    ctx.fillText(ship.name, p.x, p.y - 34);
    if (ship.hull < ship.maxHull) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - 22, p.y + 30, 44, 5);
      ctx.fillStyle = ship.hull / ship.maxHull > 0.35 ? '#9fc46a' : '#c4503c';
      ctx.fillRect(p.x - 22, p.y + 30, 44 * clamp(ship.hull / ship.maxHull, 0, 1), 5);
    }
    ctx.restore();
  }
}

// The dotted arc on the water: where the player's broadside will fall, drawn
// as a dotted line of splash marks along the arc's ground track, with the
// arc itself ghosted above it. Shown while she can fire.
function drawAimArc(ctx, state) {
  const p = state.player;
  if (p.sunk || p.reload > 0 || state.over) return;
  // The calm scenes carry no aim: only the battle picture shows the arc.
  if (state.shotScene === 'start' || state.shotScene === 'port') return;
  const arc = aimArc(p, state.aim.x, state.aim.y);
  ctx.save();
  // The arc in the air, faint.
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  arc.pts.forEach((pt, i) => {
    const s = toScreen(state, pt.x, pt.y - pt.z * 0.45);
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  });
  ctx.stroke();
  // The fall of shot on the water: the dotted line the chart promises.
  ctx.fillStyle = 'rgba(255,246,214,0.95)';
  for (let i = 2; i < arc.pts.length; i += 2) {
    const pt = arc.pts[i];
    const s = toScreen(state, pt.x, pt.y);
    ctx.beginPath(); ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  const end = arc.pts[arc.pts.length - 1];
  const e = toScreen(state, end.x, end.y);
  ctx.strokeStyle = 'rgba(255,246,214,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(e.x, e.y, 8, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// Shot in flight, splashes, sparks and floating loot.
function drawEffects(ctx, state) {
  for (const b of state.balls) {
    const pos = ballPos(b);
    const s = toScreen(state, pos.x, pos.y);
    ctx.fillStyle = 'rgba(10,20,26,0.35)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14100b';
    ctx.beginPath(); ctx.arc(s.x, s.y - pos.z * 0.45, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const sp of state.splashes) {
    const s = toScreen(state, sp.x, sp.y);
    const t = sp.t / sp.life;
    ctx.strokeStyle = `rgba(230,248,250,${0.85 * (1 - t)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 4 + t * 17, (4 + t * 17) * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(230,248,250,${0.7 * (1 - t)})`;
    ctx.fillRect(s.x - 1, s.y - 12 * (1 - t) - 3, 2, 6);
  }
  for (const sk of state.sparks) {
    const s = toScreen(state, sk.x, sk.y);
    ctx.fillStyle = 'rgba(255,166,66,0.9)';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.7 + sk.t * 9;
      ctx.fillRect(s.x + Math.cos(a) * sk.t * 26, s.y + Math.sin(a) * sk.t * 18 - 4, 2.4, 2.4);
    }
  }
  for (const l of state.loot) {
    const s = toScreen(state, l.x, l.y + swellHeight(l.x, l.y, state.time) * 2);
    ctx.save();
    ctx.translate(s.x, s.y);
    if (l.kind === 'gold') {
      ctx.fillStyle = '#7a5a22';
      ctx.fillRect(-8, -5, 16, 10);
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(-8, -2, 16, 3);
    } else {
      ctx.fillStyle = '#8a5a2e';
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#4c3016';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
    }
    ctx.restore();
  }
}

// The compass rose, drawn on the chart itself at a fixed anchorage of the
// view's corner, with the wind arrow laid over it.
function drawCompass(ctx, state) {
  const cx = VIEW_W - 74;
  const cy = 74;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(16,38,52,0.55)';
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(233,220,188,0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? 40 : 24;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(233,220,188,0.9)' : 'rgba(233,220,188,0.4)';
    ctx.stroke();
  }
  ctx.fillStyle = PARCH;
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -50);
  // The wind arrow: where the wind blows toward.
  ctx.rotate(state.wind.dir);
  ctx.fillStyle = '#7fd4e6';
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(16, -6); ctx.lineTo(16, 6); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The whole frame.
export function draw(ctx, state) {
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawSea(ctx, state);
  for (const isl of state.world.islands) drawIsland(ctx, state, isl);
  for (const port of state.world.ports) drawPort(ctx, state, port);
  drawAimArc(ctx, state);
  for (const e of state.enemies) drawShip(ctx, state, e);
  drawShip(ctx, state, state.player);
  drawEffects(ctx, state);
  ctx.restore();
  drawCompass(ctx, state);
  // A parchment edge around the chart.
  ctx.strokeStyle = 'rgba(233,220,188,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, VIEW_W - 3, VIEW_H - 3);
}
