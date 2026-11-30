// The Gilded Wake — config.js
// Every tuning number for the game lives here: the chart, the ships, the goods, the ports.
// Nothing in this file runs; the other modules read it.

// The charted sea, in world units (roughly metres on the chart).
export const WORLD_W = 4400;
export const WORLD_H = 3100;

// The season: the player has this many in-game days to fill the strongbox.
export const SEASON_DAYS = 30;
export const DAY_LENGTH_S = 75; // seconds of sailing per in-game day
export const STRONGBOX_GOAL = 600; // doubloons of net worth that win the season

// Goods traded between ports. base is the mid price; every port bends it.
export const GOODS = [
  { id: 'rum', name: 'Barrels of Rum', base: 22, weight: 1 },
  { id: 'silk', name: 'Bolts of Silk', base: 64, weight: 1 },
  { id: 'spice', name: 'Sacks of Spice', base: 41, weight: 1 },
  { id: 'sugar', name: 'Crates of Sugar', base: 15, weight: 1 },
  { id: 'shot', name: 'Casks of Shot', base: 18, weight: 1 },
];

// Ports of the Gilded Wake. anchor is the island index and the bearing (radians)
// around that island's shore where the harbour sits. prices bends each good's
// price at this port: below 1 the port sells cheap, above 1 it buys dear.
export const PORT_DEFS = [
  { name: 'Port Saffron', island: 0, bearing: 0.6, prices: { rum: 0.8, silk: 1.5, spice: 1.7, sugar: 0.9, shot: 1.1 } },
  { name: 'Kestrel Bay', island: 1, bearing: 2.4, prices: { rum: 1.4, silk: 0.7, spice: 0.9, sugar: 1.2, shot: 1.0 } },
  { name: 'The Gilded Wake', island: 2, bearing: -0.8, prices: { rum: 1.1, silk: 1.2, spice: 1.1, sugar: 1.1, shot: 0.8 } },
  { name: 'Marrow Deep', island: 3, bearing: 3.6, prices: { rum: 1.6, silk: 0.9, spice: 0.6, sugar: 1.4, shot: 1.3 } },
  { name: 'Lantern Rock', island: 4, bearing: 1.8, prices: { rum: 0.9, silk: 1.6, spice: 1.3, sugar: 0.6, shot: 1.2 } },
];

// Ship kinds. sails is how many masts the silhouette carries; guns is one broadside.
export const SHIP_KINDS = {
  sloop: { name: 'Sloop', hull: 46, speed: 62, guns: 3, masts: 1, turn: 1.5 },
  brig: { name: 'Brig', hull: 78, speed: 52, guns: 5, masts: 2, turn: 1.1 },
  frigate: { name: 'Frigate', hull: 120, speed: 46, guns: 7, masts: 3, turn: 0.85 },
};

// The player's ship at the season's start.
export const PLAYER_START = {
  kind: 'brig',
  gold: 60,
  crew: 14,
  crewMax: 30,
  holdMax: 24,
  cargo: { rum: 4, sugar: 3 },
};

// Sailing model numbers (ships.js reads these).
export const SAIL = {
  maxSpeedWind: 26, // world units per second the wind itself pushes a full sail
  ironsAngle: 0.61, // radians off the wind where the sail stops drawing (35 degrees)
  accel: 14, // how fast a ship gathers way
  drag: 0.55, // water drag per second at speed
  cargoDrag: 0.45, // fraction of speed lost with a completely full hold
  reloadBase: 4.2, // seconds to reload a broadside with a full crew
  reloadCrewFloor: 0.45, // reload never takes longer than base / this fraction of crew
};

// Cannon numbers (combat.js reads these).
export const CANNON = {
  range: 460, // the arc is drawn out to this far
  flightTime: 1.15, // seconds a ball is in the air at full range
  ballDamage: 9, // hull points per ball that strikes
  ballSpeedZ: 150, // visual height of the arc's crown
  spread: 0.045, // radians of scatter across a broadside
};
