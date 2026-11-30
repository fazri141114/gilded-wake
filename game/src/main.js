// The Gilded Wake — main.js
// The conductor: builds the chart and the cast, runs the season day by day,
// turns keys and mouse into orders, docks the ship, pays the crew, and keeps
// the panel ashore (the DOM) in step with the sea (the canvas). It also
// stages the three screenshot scenes the ?shot= parameter names — the game
// rendering its own real state, as the maker's shots require.

import { PLAYER_START, GOODS, SEASON_DAYS, DAY_LENGTH_S, STRONGBOX_GOAL } from './config.js';
import { makeRng, clamp } from './random.js';
import { buildWorld, makeWind, sailFactor } from './world.js';
import { makeShip, makeEnemy, stepShip, stepEnemy, enemyWantsFire, cargoUnits } from './ships.js';
import { fireBroadside, stepBalls, stepLoot, wreckLoot } from './combat.js';
import { dockedPort, buyGood, sellGood, hireCrew, repairHull, crewWages, settlePrices, netWorth, goodName } from './trade.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { draw, VIEW_W, VIEW_H } from './render.js';

// ---- setup ---------------------------------------------------------------

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const shotScene = params.get('shot'); // null in play; 'start' | 'battle' | 'port' for shots

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const input = makeInput(canvas);
const audio = makeAudio();
input.wakeAudio = () => audio.wake();

const world = buildWorld(seed);
const wind = makeWind(seed);
world.windRef = wind;
const rng = makeRng(seed * 31 + 5);

// The natural mid price of every good at every port, for the daily settling.
const homeBooks = new Map();
for (const port of world.ports) {
  for (const g of GOODS) homeBooks.set(port.name + ':' + g.id, port.prices[g.id].mid);
}

// The player starts in Port Saffron's harbour, bow to the open sea.
const home = world.ports[0];
const awayX = home.x - home.island.x;
const awayY = home.y - home.island.y;
const awayLen = Math.hypot(awayX, awayY) || 1;
const player = makeShip(PLAYER_START.kind, home.x + (awayX / awayLen) * 150, home.y + (awayY / awayLen) * 150,
  Math.atan2(awayY, awayX), { name: 'Your Brig', crew: PLAYER_START.crew, cargo: { ...PLAYER_START.cargo }, holdMax: PLAYER_START.holdMax, sail: 0.4 });
player.gold = PLAYER_START.gold;
player.crewMax = PLAYER_START.crewMax;
player.firedRecently = 0;

const enemies = [
  makeEnemy(rng, 'frigate', 2950, 1480, 'hunter', 'Widowmaker'),
  makeEnemy(rng, 'brig', 880, 2150, 'hunter', 'Carrion'),
  makeEnemy(rng, 'sloop', 1750, 640, 'trader', 'Moth'),
  makeEnemy(rng, 'brig', 3350, 2450, 'trader', 'Pale Merchant'),
  makeEnemy(rng, 'sloop', 660, 1450, 'trader', 'Little Gull'),
];

const state = {
  world, wind, player, enemies,
  balls: [], splashes: [], sparks: [], loot: [],
  log: [], audio,
  cam: { x: player.x, y: player.y },
  aim: { x: player.x + 200, y: player.y },
  time: 0, day: 1, dayT: 0,
  shake: 0, over: false, won: false,
  started: !!shotScene,
  shotScene,
  docked: null,
};

// combat.js pushes its lines straight onto state.log; route every push
// through the ship's log on the panel as well.
const rawPush = state.log.push.bind(state.log);
function logLine(text) {
  rawPush(text);
  const list = document.getElementById('log-list');
  const li = document.createElement('li');
  li.textContent = text;
  list.prepend(li);
  while (list.children.length > 30) list.lastChild.remove();
}
state.log.push = (...items) => { for (const t of items) logLine(t); return state.log.length; };

logLine(`Day 1 of the season. The strongbox wants ${STRONGBOX_GOAL} doubloons of worth.`);
logLine('You lie in Port Saffron harbour. Silk and spice sell dear here; rum is cheap.');

// ---- screenshot scenes -----------------------------------------------------
// Each scene places real ships in real states and lets the game run; the
// maker's camera (shots.json) photographs what the game itself draws.

if (shotScene === 'start') {
  player.x = 1500; player.y = 950; player.heading = 0.5; player.sail = 1; player.speed = 34;
  const moth = enemies[2];
  moth.x = 1905; moth.y = 795; moth.heading = 2.7; moth.sail = 0.9; moth.speed = 20;
  state.cam.x = player.x; state.cam.y = player.y;
}
if (shotScene === 'battle') {
  // Open water south-west of the great island — checked clear of every shore.
  player.x = 1600; player.y = 2420; player.heading = -0.7; player.sail = 0.85; player.speed = 16;
  const widow = enemies[0];
  widow.x = 1890; widow.y = 2300; widow.heading = 2.4; widow.sail = 0.8; widow.speed = 10;
  widow.ai.state = 'chase';
  state.aim.x = widow.x; state.aim.y = widow.y;
  state.battleAt = 0.5; // the broadside leaves half a second in
  state.cam.x = player.x + 120; state.cam.y = player.y - 40;
}
if (shotScene === 'port') {
  const bay = world.ports[1];
  // Alongside the jetty: in the harbour water, a little way off the beach.
  const nx = bay.x - bay.island.x;
  const ny = bay.y - bay.island.y;
  const nl = Math.hypot(nx, ny) || 1;
  player.x = bay.x + (nx / nl) * 52; player.y = bay.y + (ny / nl) * 52;
  player.speed = 0; player.sail = 0.15;
  player.heading = Math.atan2(bay.dockY - bay.y, bay.dockX - bay.x);
  player.gold = 140;
  state.cam.x = player.x; state.cam.y = player.y;
}

// ---- the panel ashore ------------------------------------------------------

const el = (id) => document.getElementById(id);
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

function refreshPanel() {
  const p = player;
  el('hud-day').textContent = String(Math.min(state.day, SEASON_DAYS));
  el('hud-goal').textContent = String(STRONGBOX_GOAL);
  el('hud-gold').textContent = String(p.gold);
  el('hud-worth').textContent = String(netWorth(state));
  el('hull-bar').style.width = `${clamp((p.hull / p.maxHull) * 100, 0, 100)}%`;
  el('hull-bar').style.background = p.hull / p.maxHull > 0.35 ? '' : '#c4503c';
  el('hull-text').textContent = `${Math.max(0, Math.ceil(p.hull))}/${p.maxHull}`;
  el('crew-text').textContent = `${p.crew} hands`;
  el('sail-text').textContent = p.sail < 0.05 ? 'furled' : p.sail > 0.95 ? 'full' : `${Math.round(p.sail * 100)}%`;
  el('speed-text').textContent = `${p.speed.toFixed(0)} knots of way`;
  el('guns-text').textContent = p.reload > 0 ? `reloading ${p.reload.toFixed(0)}s` : `${p.guns} a side, loaded`;
  const windName = COMPASS[Math.round(((wind.dir % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8];
  el('wind-text').textContent = `to the ${windName}, ${wind.strength > 1 ? 'gusting' : wind.strength > 0.6 ? 'fresh' : 'light'}`;
  const f = sailFactor(p.heading, wind.dir, 0.61);
  el('point-text').textContent = f > 0.85 ? 'running free' : f > 0.6 ? 'on a reach' : f > 0.3 ? 'close hauled' : 'IN IRONS — bear away!';
  el('hold-text').textContent = `(${cargoUnits(p)}/${p.holdMax} in the hold)`;
  const hold = el('hold-list');
  hold.innerHTML = '';
  let any = false;
  for (const g of GOODS) {
    const n = p.cargo[g.id] ?? 0;
    if (n <= 0) continue;
    any = true;
    const li = document.createElement('li');
    li.innerHTML = `<span>${g.name}</span><b>${n}</b>`;
    hold.appendChild(li);
  }
  if (!any) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="dim">The hold is empty.</span>';
    hold.appendChild(li);
  }
  // The port panel opens when she lies in a harbour.
  const port = state.docked;
  el('port-panel').classList.toggle('hidden', !port);
  if (port) {
    el('port-name').textContent = port.name;
    const rows = el('trade-rows');
    rows.innerHTML = '';
    for (const g of GOODS) {
      const row = document.createElement('div');
      row.className = 'trade-row';
      const held = p.cargo[g.id] ?? 0;
      row.innerHTML = `<span>${g.name}${held ? ` <span class="dim">(${held})</span>` : ''}</span>
        <span class="price">buy ${port.prices[g.id].buy} · sell ${port.prices[g.id].sell}</span>`;
      const buy = document.createElement('button');
      buy.textContent = 'Buy';
      buy.addEventListener('click', () => { el('port-msg').textContent = buyGood(state, port, g.id); refreshPanel(); });
      const sell = document.createElement('button');
      sell.textContent = 'Sell';
      sell.addEventListener('click', () => { el('port-msg').textContent = sellGood(state, port, g.id); refreshPanel(); });
      row.appendChild(buy);
      row.appendChild(sell);
      rows.appendChild(row);
    }
  }
}

el('hire-btn').addEventListener('click', () => {
  if (state.docked) { el('port-msg').textContent = hireCrew(state, state.docked); refreshPanel(); }
});
el('repair-btn').addEventListener('click', () => {
  if (state.docked) { el('port-msg').textContent = repairHull(state, state.docked); refreshPanel(); }
});

// ---- the season's turn -----------------------------------------------------

function dawn() {
  state.day += 1;
  const wages = crewWages(player);
  if (player.gold >= wages) {
    player.gold -= wages;
    logLine(`Day ${state.day}. The crew's wages: ${wages} doubloons.`);
  } else {
    player.gold = 0;
    const left = Math.min(3, Math.max(0, player.crew - 6));
    player.crew -= left;
    logLine(`Day ${state.day}. No coin for wages — ${left} hands leave the ship.`);
  }
  settlePrices(world, homeBooks);
  audio.bell();
  if (state.day > SEASON_DAYS) endSeason(netWorth(state) >= STRONGBOX_GOAL);
}

function endSeason(wonSeason) {
  if (state.over) return;
  state.over = true;
  state.won = wonSeason;
  if (shotScene) return;
  el('end-title').textContent = wonSeason ? 'The Strongbox Is Full' : player.sunk ? 'Down to the Deep' : 'The Season Turns';
  el('end-text').textContent = wonSeason
    ? `Worth ${netWorth(state)} doubloons on day ${Math.min(state.day, SEASON_DAYS)} — a captain's season. The Wake is yours.`
    : player.sunk
      ? 'Your brig goes down with her colours flying. The sea keeps what it takes.'
      : `Thirty days gone, and the strongbox holds ${netWorth(state)} of ${STRONGBOX_GOAL}. Another season, another wind.`;
  el('end-overlay').classList.remove('hidden');
}

el('set-sail').addEventListener('click', () => {
  state.started = true;
  audio.wake();
  el('start-overlay').classList.add('hidden');
});
el('again-btn').addEventListener('click', () => location.reload());
if (shotScene) el('start-overlay').classList.add('hidden');

// ---- the loop --------------------------------------------------------------

let last = performance.now();
let panelT = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.started) { draw(ctx, state); return; }
  state.time += dt;

  // The mouse aims on the chart; the camera follows the ship.
  state.cam.x = clamp(player.x, VIEW_W / 2 - 200, world.w - VIEW_W / 2 + 200);
  state.cam.y = clamp(player.y, VIEW_H / 2 - 160, world.h - VIEW_H / 2 + 160);
  if (shotScene === 'battle') {
    state.cam.x = player.x + 120;
    state.cam.y = player.y - 40;
  }
  input.mouseWorld.x = input.mouseScreen.x + state.cam.x - VIEW_W / 2;
  input.mouseWorld.y = input.mouseScreen.y + state.cam.y - VIEW_H / 2;
  if (!shotScene) { state.aim.x = input.mouseWorld.x; state.aim.y = input.mouseWorld.y; }

  wind.update(dt);

  // The player's orders.
  const sailTarget = clamp(player.sail + input.sailDelta() * dt * 1.4, 0, 1);
  stepShip(player, dt, wind, world, input.helm(), shotScene ? player.sail : sailTarget);
  if (player.firedRecently > 0) player.firedRecently -= dt;

  // Fire: a click or Space, toward the aim, when the guns bear and are loaded.
  if (shotScene === 'battle' && !state.battleFired && state.time > (state.battleAt ?? 0.5)) {
    state.battleFired = true;
    const widow = enemies[0];
    fireBroadside(state, player, widow.x, widow.y, rng);
  }
  if (shotScene === 'battle' && state.battleFired) {
    player.reload = 0; // keep the arc drawn over the falling shot, for the picture
    state.aim.x = enemies[0].x; state.aim.y = enemies[0].y;
  }
  if (!shotScene && input.fireAsked) {
    if (fireBroadside(state, player, state.aim.x, state.aim.y, rng)) {
      logLine('Broadside!');
    }
  }
  input.fireAsked = false;

  // The other sails think and sail; hunters shoot back.
  for (const e of enemies) {
    if (e.firedRecently > 0) e.firedRecently -= dt;
    stepEnemy(e, dt, world, player, rng);
    if (enemyWantsFire(e, player)) {
      const lead = 0.45;
      fireBroadside(state, e, player.x + Math.cos(player.heading) * player.speed * lead,
        player.y + Math.sin(player.heading) * player.speed * lead, rng);
    }
    if (e.sunk && !e.looted && e.sinkT > 1.2) {
      e.looted = true;
      state.loot.push(...wreckLoot(rng, e));
    }
  }
  state.enemies = enemies.filter((e) => !(e.sunk && e.sinkT > 8));
  enemies.length = 0;
  enemies.push(...state.enemies);

  stepBalls(state, dt);
  stepLoot(state, dt);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 14);

  // Docking and the day's turn.
  state.docked = dockedPort(state);
  state.dayT += dt;
  if (state.dayT >= DAY_LENGTH_S) { state.dayT = 0; dawn(); }
  if (!state.over && netWorth(state) >= STRONGBOX_GOAL) endSeason(true);
  if (!state.over && player.sunk && player.sinkT > 2) endSeason(false);

  panelT -= dt;
  if (panelT <= 0) { panelT = 0.25; refreshPanel(); }
  draw(ctx, state);
}
requestAnimationFrame(frame);
refreshPanel();
