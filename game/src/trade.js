// The Gilded Wake — trade.js
// The shore side of the game: what a port buys and sells, the crew a captain
// hires and feeds, the carpenter's bill for a holed hull, and the worth of
// everything the player owns. Prices move as goods move: sell a port a flood
// of rum and its rum price falls for everyone, for days.

import { GOODS } from './config.js';
import { cargoUnits } from './ships.js';
import { clamp } from './random.js';

// A port is in reach when the player lies in its harbour water, nearly still.
export function portInReach(state, port) {
  const p = state.player;
  return Math.hypot(p.x - port.x, p.y - port.y) < 120 && p.speed < 7;
}

// Any port in reach, or null.
export function dockedPort(state) {
  for (const port of state.world.ports) if (portInReach(state, port)) return port;
  return null;
}

// Buy one unit of a good at a port. Returns a line for the log.
export function buyGood(state, port, goodId) {
  const p = state.player;
  const price = port.prices[goodId].buy;
  if (p.gold < price) return 'Not enough doubloons for that.';
  if (cargoUnits(p) >= p.holdMax) return 'The hold is full — sell something first.';
  p.gold -= price;
  p.cargo[goodId] = (p.cargo[goodId] ?? 0) + 1;
  movePrice(port, goodId, +1);
  return `Bought 1 of ${goodName(goodId)} for ${price}.`;
}

// Sell one unit of a good at a port.
export function sellGood(state, port, goodId) {
  const p = state.player;
  if ((p.cargo[goodId] ?? 0) <= 0) return `No ${goodName(goodId)} in the hold.`;
  const price = port.prices[goodId].sell;
  p.gold += price;
  p.cargo[goodId] -= 1;
  movePrice(port, goodId, -1);
  return `Sold 1 of ${goodName(goodId)} for ${price}.`;
}

// Trade moves the mid price a little; the buy/sell spread follows it.
function movePrice(port, goodId, dir) {
  const book = port.prices[goodId];
  book.mid = clamp(book.mid * (dir > 0 ? 1.015 : 0.985), 2, 400);
  book.buy = Math.max(1, Math.round(book.mid * 1.12));
  book.sell = Math.max(1, Math.round(book.mid * 0.88));
}

// Every price drifts back toward its port's natural level, once a day, so a
// flooded market recovers and a drained one fills again.
export function settlePrices(world, homeBooks) {
  for (const port of world.ports) {
    for (const g of GOODS) {
      const book = port.prices[g.id];
      const home = homeBooks.get(port.name + ':' + g.id);
      book.mid += (home - book.mid) * 0.25;
      book.buy = Math.max(1, Math.round(book.mid * 1.12));
      book.sell = Math.max(1, Math.round(book.mid * 0.88));
    }
  }
}

// Hire one hand at a port: 6 doubloons, signed on the spot.
export function hireCrew(state, port) {
  const p = state.player;
  if (p.crew >= p.crewMax) return 'The ship is fully manned.';
  if (p.gold < 6) return 'A hand costs 6 doubloons to sign on.';
  p.gold -= 6;
  p.crew += 1;
  return `A new hand signs on at ${port.name}. Crew: ${p.crew}.`;
}

// Repair one point of hull at a port: 2 doubloons a point, carpenter's rates.
export function repairHull(state, port) {
  const p = state.player;
  if (p.hull >= p.maxHull) return 'The hull is whole already.';
  const points = Math.min(p.maxHull - p.hull, Math.floor(p.gold / 2));
  if (points <= 0) return 'Repairs cost 2 doubloons a point.';
  p.gold -= points * 2;
  p.hull += points;
  return `The carpenter patches ${points} of hull at ${port.name}.`;
}

// The crew eats: one doubloon a day for every ten hands, paid at dawn. A crew
// unpaid for long starts to leave — trade.js only reports; main.js acts.
export function crewWages(player) {
  return Math.ceil(player.crew / 10);
}

// The player's whole worth: purse, cargo at mid prices, and the ship herself.
export function netWorth(state) {
  const p = state.player;
  let worth = p.gold + 120;
  for (const g of GOODS) worth += (p.cargo[g.id] ?? 0) * g.base;
  return Math.round(worth);
}

export function goodName(goodId) {
  const g = GOODS.find((x) => x.id === goodId);
  return g ? g.name : goodId;
}
