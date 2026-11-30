// The Gilded Wake — ships.js
// Ships and how they move: the sailing model (wind, sail trim, cargo drag),
// the helm, grounding on a shore, and the minds of the other sails on the
// chart — traders that run, hunters that chase, and anything that flees a
// fight it is losing.

import { SHIP_KINDS, SAIL, WORLD_W, WORLD_H } from './config.js';
import { sailFactor, onLand } from './world.js';
import { clamp, angleDelta, range } from './random.js';

let nextId = 1;

// A ship. heading is where the bow points; sail is canvas set, 0..1; helm is
// the rudder order, -1..1. cargo maps good id to units carried.
export function makeShip(kind, x, y, heading, opts = {}) {
  const spec = SHIP_KINDS[kind];
  return {
    id: nextId++,
    kind,
    name: opts.name ?? spec.name,
    x, y, heading,
    speed: 0,
    sail: opts.sail ?? 0.7,
    helm: 0,
    hull: opts.hull ?? spec.hull,
    maxHull: spec.hull,
    guns: spec.guns,
    crew: opts.crew ?? 12,
    cargo: opts.cargo ?? {},
    cargoWeight: 0,
    holdMax: opts.holdMax ?? 20,
    reload: 0,
    ai: opts.ai ?? null, // null for the player; {state, tx, ty, thinkT} for others
    sunk: false,
    sinkT: 0,
    flash: 0, // hull-hit flash timer, read by render.js
    aground: false,
  };
}

// Total units in the hold.
export function cargoUnits(ship) {
  let n = 0;
  for (const id in ship.cargo) n += ship.cargo[id];
  return n;
}

// Advance one ship one step. helm and sailTarget are its orders this step
// (the player's keys, or its AI's choice). Returns nothing; writes the ship.
export function stepShip(ship, dt, wind, world, helm, sailTarget) {
  if (ship.sunk) {
    ship.sinkT += dt;
    ship.speed = Math.max(0, ship.speed - dt * 8);
    return;
  }
  const spec = SHIP_KINDS[ship.kind];
  ship.helm = clamp(helm, -1, 1);
  // Canvas goes up and down at a crew's pace, not at a key's pace.
  const trimRate = 0.55 + ship.crew * 0.012;
  ship.sail += clamp(sailTarget - ship.sail, -trimRate * dt, trimRate * dt);
  ship.sail = clamp(ship.sail, 0, 1);

  // The wind's push on this point of sail, less what a full hold costs.
  const fullness = clamp(cargoUnits(ship) / Math.max(1, ship.holdMax), 0, 1);
  const drive = sailFactor(ship.heading, wind.dir, SAIL.ironsAngle)
    * wind.strength * ship.sail * (spec.speed + SAIL.maxSpeedWind)
    * (1 - SAIL.cargoDrag * fullness);
  ship.speed += (drive - ship.speed) * Math.min(1, dt * (SAIL.accel / 22));
  ship.speed -= ship.speed * SAIL.drag * dt * 0.35;
  if (ship.speed < 0) ship.speed = 0;

  // The helm answers at once, and answers better with way on.
  const rudder = ship.helm * spec.turn * clamp(0.35 + ship.speed / 40, 0.35, 1.25);
  ship.heading += rudder * dt;

  const nx = ship.x + Math.cos(ship.heading) * ship.speed * dt;
  const ny = ship.y + Math.sin(ship.heading) * ship.speed * dt;
  if (onLand(world, nx, ny)) {
    // A shore stops a ship dead and costs paint: she grounds, and backs off.
    ship.aground = true;
    ship.speed = 0;
    ship.hull = Math.max(1, ship.hull - 2 * dt);
    ship.x -= Math.cos(ship.heading) * 6 * dt;
    ship.y -= Math.sin(ship.heading) * 6 * dt;
  } else {
    ship.aground = false;
    ship.x = clamp(nx, 30, WORLD_W - 30);
    ship.y = clamp(ny, 30, WORLD_H - 30);
  }
  if (ship.reload > 0) ship.reload -= dt;
  if (ship.flash > 0) ship.flash -= dt;
}

// Seconds a broadside takes to reload for this ship: more crew, faster guns.
export function reloadTime(ship) {
  const frac = clamp(ship.crew / 16, SAIL.reloadCrewFloor, 1.15);
  return SAIL.reloadBase / frac;
}

// The other sails. Kinds of mind: 'trader' sails port to port and runs from
// trouble; 'hunter' patrols and closes with the player when she is near or
// has fired; both flee when their hull is spent.
export function makeEnemy(rng, kind, x, y, mind, name) {
  const ship = makeShip(kind, x, y, range(rng, 0, Math.PI * 2), {
    name,
    ai: { mind, state: 'sail', tx: x, ty: y, thinkT: range(rng, 0.5, 2), portIdx: 0 },
    cargo: mind === 'trader' ? { rum: 5, silk: 2 } : { shot: 3 },
    crew: kind === 'frigate' ? 20 : 13,
  });
  return ship;
}

// Steer a ship toward a point: returns [helm, sailTarget].
function steerTo(ship, tx, ty, sailWanted) {
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  const d = angleDelta(ship.heading, want);
  return [clamp(d * 1.6, -1, 1), sailWanted];
}

// One think-step for an enemy: chooses its orders. combat.js asks
// enemyWantsFire() whether it shoots this step.
export function stepEnemy(ship, dt, world, player, rng) {
  const ai = ship.ai;
  ai.thinkT -= dt;
  const distP = Math.hypot(player.x - ship.x, player.y - ship.y);
  if (ai.thinkT <= 0) {
    ai.thinkT = range(rng, 0.4, 0.9);
    if (ship.hull < ship.maxHull * 0.3 && ai.state !== 'flee') ai.state = 'flee';
    if (ai.mind === 'hunter') {
      if (ai.state !== 'flee' && (distP < 520 || player.firedRecently > 0)) ai.state = 'chase';
      else if (ai.state === 'chase' && distP > 760) ai.state = 'sail';
    }
    if (ai.state === 'sail') {
      // Sail to a port, then to the next: the chart is worth crossing.
      const port = world.ports[ai.portIdx % world.ports.length];
      ai.tx = port.x + range(rng, -160, 160);
      ai.ty = port.y + range(rng, -160, 160);
      if (Math.hypot(ai.tx - ship.x, ai.ty - ship.y) < 190) ai.portIdx++;
    }
    if (ai.state === 'flee') {
      ai.tx = ship.x + (ship.x - player.x) * 2;
      ai.ty = ship.y + (ship.y - player.y) * 2;
    }
    if (ai.state === 'chase') {
      // Aim for a firing position off the player's beam, not her stern.
      const side = (ship.id % 2 === 0) ? 1 : -1;
      ai.tx = player.x + Math.cos(player.heading + side * 1.35) * 240;
      ai.ty = player.y + Math.sin(player.heading + side * 1.35) * 240;
    }
  }
  const sailWanted = ai.state === 'flee' ? 1 : 0.8;
  const [helm, sail] = steerTo(ship, ai.tx, ai.ty, sailWanted);
  stepShip(ship, dt, world.windRef, world, helm, sail);
}

// Whether an enemy opens fire this step: a hunter in range, broadside bearing.
export function enemyWantsFire(ship, player) {
  if (ship.sunk || ship.reload > 0 || ship.ai.state !== 'chase') return false;
  const d = Math.hypot(player.x - ship.x, player.y - ship.y);
  if (d > 430 || d < 90) return false;
  const bearing = Math.atan2(player.y - ship.y, player.x - ship.x);
  const off = Math.abs(angleDelta(ship.heading, bearing));
  return off > 0.7 && off < 2.4; // the guns bear abeam, not ahead or astern
}
