// The Gilded Wake — combat.js
// Broadsides: the dotted arc drawn on the water where the shot will fall, the
// balls in the air along it, the splashes where they miss, and the loot a
// sunken ship leaves floating for whoever sails over it.

import { CANNON } from './config.js';
import { reloadTime } from './ships.js';
import { clamp, range } from './random.js';

// The fall of shot from a ship toward a target point: a list of points along
// the arc, each with its height z, so render.js can draw the dotted line on
// the water and the balls above it. The broadside leaves from the beam the
// target lies on, and the arc's length is the distance to the target, capped
// at the guns' range.
export function aimArc(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.min(Math.hypot(dx, dy), CANNON.range);
  const ang = Math.atan2(dy, dx);
  const side = Math.sign(Math.sin(ang - ship.heading)) || 1;
  const ox = ship.x + Math.cos(ship.heading + side * Math.PI / 2) * 16;
  const oy = ship.y + Math.sin(ship.heading + side * Math.PI / 2) * 16;
  const pts = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      x: ox + Math.cos(ang) * dist * t,
      y: oy + Math.sin(ang) * dist * t,
      z: Math.sin(t * Math.PI) * CANNON.ballSpeedZ * (dist / CANNON.range),
    });
  }
  return { pts, ang, dist, side, ox, oy };
}

// Fire a broadside from ship toward (tx, ty). Balls are pushed onto state.balls
// with their own scatter; the ship's reload clock starts. Returns true if she
// fired (she may be unloaded, or sunk, or the target abeam of neither side).
export function fireBroadside(state, ship, tx, ty, rng) {
  if (ship.sunk || ship.reload > 0) return false;
  const arc = aimArc(ship, tx, ty);
  for (let i = 0; i < ship.guns; i++) {
    const scatter = range(rng, -CANNON.spread, CANNON.spread) + (i - (ship.guns - 1) / 2) * 0.012;
    const dist = arc.dist * range(rng, 0.94, 1.05);
    state.balls.push({
      ox: arc.ox, oy: arc.oy,
      dx: Math.cos(arc.ang + scatter), dy: Math.sin(arc.ang + scatter),
      dist, t: 0,
      flight: CANNON.flightTime * (dist / CANNON.range),
      from: ship,
    });
  }
  ship.reload = reloadTime(ship);
  ship.firedRecently = 6;
  state.shake = Math.min(7, (state.shake ?? 0) + 3.5);
  if (state.audio) state.audio.boom(ship.guns);
  return true;
}

// Advance every ball; a ball lands when its time is up, and then it either
// strikes a ship near its fall or raises a splash. Sinking is marked here;
// main.js turns a fresh wreck into floating loot, once.
export function stepBalls(state, dt) {
  const still = [];
  for (const b of state.balls) {
    b.t += dt;
    if (b.t < b.flight) { still.push(b); continue; }
    const fx = b.ox + b.dx * b.dist;
    const fy = b.oy + b.dy * b.dist;
    let hit = null;
    for (const s of [state.player, ...state.enemies]) {
      if (s === b.from || s.sunk) continue;
      const r = s.kind === 'frigate' ? 40 : 32;
      if (Math.hypot(s.x - fx, s.y - fy) < r) { hit = s; break; }
    }
    if (hit) {
      hit.hull -= CANNON.ballDamage;
      hit.flash = 0.25;
      state.shake = Math.min(9, (state.shake ?? 0) + 2);
      state.sparks.push({ x: fx, y: fy, t: 0, life: 0.4 });
      if (state.audio) state.audio.thud();
      if (hit.hull <= 0 && !hit.sunk) {
        hit.sunk = true;
        hit.sinkT = 0;
        state.log.push(`${hit.name} is sinking!`);
      }
    } else {
      state.splashes.push({ x: fx, y: fy, t: 0, life: 0.8 });
      if (state.audio) state.audio.splash();
    }
  }
  state.balls = still;
  for (const s of state.splashes) s.t += dt;
  state.splashes = state.splashes.filter((s) => s.t < s.life);
  for (const s of state.sparks) s.t += dt;
  state.sparks = state.sparks.filter((s) => s.t < s.life);
}

// Where a ball is right now, for render.js: along its line, at its height.
export function ballPos(b) {
  const t = clamp(b.t / b.flight, 0, 1);
  return {
    x: b.ox + b.dx * b.dist * t,
    y: b.oy + b.dy * b.dist * t,
    z: Math.sin(t * Math.PI) * CANNON.ballSpeedZ * (b.dist / CANNON.range),
  };
}

// The loot of a wreck: barrels and a strongbox, dropped where she went down.
// main.js calls this once per wreck and marks the ship looted.
export function wreckLoot(rng, ship) {
  const loot = [];
  for (const id in ship.cargo) {
    if (ship.cargo[id] > 0) {
      loot.push({ kind: 'cargo', good: id, units: ship.cargo[id], x: ship.x + range(rng, -50, 50), y: ship.y + range(rng, -50, 50), t: 0 });
    }
  }
  loot.push({ kind: 'gold', gold: 18 + Math.floor(rng() * 30), x: ship.x + range(rng, -40, 40), y: ship.y + range(rng, -40, 40), t: 0 });
  return loot;
}

// Sail over loot to take it: cargo needs hold room, gold goes to the purse.
export function stepLoot(state, dt) {
  const p = state.player;
  const kept = [];
  for (const l of state.loot) {
    l.t += dt;
    const d = Math.hypot(p.x - l.x, p.y - l.y);
    if (d < 34 && !p.sunk) {
      if (l.kind === 'gold') {
        p.gold += l.gold;
        state.log.push(`Fished a strongbox from the wreck: +${l.gold} doubloons.`);
        if (state.audio) state.audio.coin();
        continue;
      }
      const room = p.holdMax - Object.values(p.cargo).reduce((a, b) => a + b, 0);
      const take = Math.min(room, l.units);
      if (take > 0) {
        p.cargo[l.good] = (p.cargo[l.good] ?? 0) + take;
        state.log.push(`Salvaged ${take} of ${l.good} from the wreck.`);
        if (state.audio) state.audio.coin();
        if (take < l.units) { l.units -= take; kept.push(l); }
        continue;
      }
    }
    if (l.t < 90) kept.push(l);
  }
  state.loot = kept;
}
