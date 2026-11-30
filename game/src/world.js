// The Gilded Wake — world.js
// Builds the charted sea from a seed: islands with wobbled shores, the harbours
// on them, the dashed sailing routes between ports, and the wind that rules
// every sail on it. Also the swell: a slow wave field the renderer draws and
// the ships ride, which never touches the helm.

import { WORLD_W, WORLD_H, PORT_DEFS, GOODS } from './config.js';
import { makeRng, range, clamp } from './random.js';

// Island centres are fixed points of the chart (so the map always reads the
// same), while each shore is wobbled by the seed into its own shape.
const ISLAND_SPOTS = [
  { x: 620, y: 560, r: 300 },
  { x: 1560, y: 430, r: 235 },
  { x: 2280, y: 1180, r: 330 },
  { x: 1180, y: 1980, r: 265 },
  { x: 3050, y: 620, r: 250 },
  { x: 3520, y: 2050, r: 360 },
  { x: 640, y: 2620, r: 210 },
  { x: 2480, y: 2680, r: 230 },
];

// One island: a centre, a mean radius and a closed shore polygon whose radius
// breathes in and out by angle, so no two headlands match.
function makeIsland(rng, spot) {
  const points = [];
  const wobble = [];
  const n = 26;
  for (let i = 0; i < n; i++) wobble.push(range(rng, 0.78, 1.22));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // Smooth the wobble so the shore has bays and points, not spikes.
    const w = (wobble[(i + n - 1) % n] + wobble[i] * 2 + wobble[(i + 1) % n]) / 4;
    points.push({ x: spot.x + Math.cos(a) * spot.r * w, y: spot.y + Math.sin(a) * spot.r * w, a });
  }
  return { x: spot.x, y: spot.y, r: spot.r, points };
}

// The shore radius of an island at a bearing, for harbour placement.
function shoreAt(island, bearing) {
  let best = island.points[0];
  let bestD = Infinity;
  for (const p of island.points) {
    const d = Math.abs(Math.atan2(Math.sin(p.a - bearing), Math.cos(p.a - bearing)));
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// A port: a harbour point just off the shore, a dock point on it, and a price
// book — each good's buy and sell price here, jittered once by the seed and
// then nudged by trade as the season runs (trade.js moves them).
function makePort(rng, def, island) {
  const shore = shoreAt(island, def.bearing);
  const out = 46; // harbour water lies this far off the beach
  const hx = shore.x + Math.cos(def.bearing) * out;
  const hy = shore.y + Math.sin(def.bearing) * out;
  const prices = {};
  for (const g of GOODS) {
    const mid = g.base * (def.prices[g.id] ?? 1) * range(rng, 0.92, 1.08);
    prices[g.id] = { buy: Math.max(1, Math.round(mid * 1.12)), sell: Math.max(1, Math.round(mid * 0.88)), mid };
  }
  return { name: def.name, island, x: hx, y: hy, dockX: shore.x, dockY: shore.y, prices };
}

// The whole chart for one seed.
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const islands = ISLAND_SPOTS.map((s) => makeIsland(rng, s));
  const ports = PORT_DEFS.map((def) => makePort(rng, def, islands[def.island]));
  // Dashed routes on the chart between neighbouring ports, drawn by render.js.
  const routes = [];
  for (let i = 0; i < ports.length; i++) {
    for (let j = i + 1; j < ports.length; j++) {
      const a = ports[i];
      const b = ports[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 1500) routes.push({ a, b });
    }
  }
  return { w: WORLD_W, h: WORLD_H, islands, ports, routes, rng };
}

// Is a point on land? Inside any island's shore polygon, by even-odd casting.
export function onLand(world, x, y) {
  for (const isl of world.islands) {
    const dx = x - isl.x;
    const dy = y - isl.y;
    if (dx * dx + dy * dy > (isl.r * 1.35) ** 2) continue;
    let inside = false;
    const pts = isl.points;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

// The wind: a direction that veers slowly, a strength that breathes, and a
// gust that arrives, holds and lets go. Ships ask sailFactor() what the wind
// is worth on their point of sail.
export function makeWind(seed) {
  const rng = makeRng(seed * 7 + 3);
  return {
    dir: range(rng, 0, Math.PI * 2), // where the wind blows TOWARD
    targetDir: 0,
    strength: 0.75, // 0..1 of a full press of wind
    gust: 0,
    gustT: range(rng, 6, 14),
    veerT: 0,
    rng,
    update(dt) {
      this.veerT -= dt;
      if (this.veerT <= 0) {
        this.targetDir = this.dir + range(this.rng, -0.7, 0.7);
        this.veerT = range(this.rng, 18, 34);
      }
      let d = this.targetDir - this.dir;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.dir += d * Math.min(1, dt * 0.05);
      this.gustT -= dt;
      if (this.gustT <= 0) {
        this.gust = range(this.rng, 0.25, 0.6);
        this.gustT = range(this.rng, 9, 20);
      }
      this.gust = Math.max(0, this.gust - dt * 0.05);
      this.strength = clamp(0.68 + Math.sin(this.dir * 3.1) * 0.1 + this.gust, 0.35, 1.25);
    },
  };
}

// How much of the wind a heading can use: nothing head-to-wind (in irons),
// everything on a run, a reach in between. heading and windDir are the way
// the ship points and the way the wind blows toward, in radians.
export function sailFactor(heading, windDir, ironsAngle) {
  const off = Math.abs(Math.atan2(Math.sin(heading - windDir), Math.cos(heading - windDir)));
  // off = PI means running dead downwind; off = 0 means pointing into the eye.
  if (off < ironsAngle) return 0.06;
  const t = (off - ironsAngle) / (Math.PI - ironsAngle);
  return 0.25 + 0.75 * Math.sin(t * Math.PI * 0.62 + 0.18);
}

// The swell: height of the sea at a point and time. Purely a thing the eye
// rides — render.js lifts the ships on it and ships.js adds its drift, but it
// never turns a rudder.
export function swellHeight(x, y, t) {
  return Math.sin(x * 0.011 + t * 0.9) * 0.5 + Math.sin(y * 0.017 - t * 0.7) * 0.35 + Math.sin((x + y) * 0.006 + t * 0.45) * 0.4;
}
