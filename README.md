# The Gilded Wake

A pirate trading-and-broadside game for the make.fun bounty
[Build the best pirate game](https://make.fun/bounty/best-pirate-game-20261130-1000).

[![Competition](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=badge)
[![Rank](https://make.fun/badge/best-pirate-game-20261130-1000/fazri141114/gilded-wake/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=badge)
[![Reward](https://make.fun/badge/best-pirate-game-20261130-1000/fazri141114/gilded-wake/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=badge)

## The game

You are the captain of a brig on a charted sea of eight islands and five
ports, and the season lasts thirty days. Fill the strongbox — 600 doubloons
of worth in purse, cargo and ship — before it turns.

- **Wind is the road.** It veers and gusts; a ship runs free downwind, crawls
  close-hauled and stops dead in irons. The compass rose on the chart carries
  the wind arrow, and the panel names your point of sail.
- **Cargo and crew trade against speed and guns.** A full hold sails slower;
  a big crew reloads the broadside faster, trims sail quicker — and eats
  wages every dawn. Prices differ by port and move as you trade: rum is cheap
  at Port Saffron and dear at Marrow Deep, silk runs the other way.
- **Broadsides are aimed on the water.** The mouse lays a dotted arc of shot
  across the sea; click or Space fires the beam's guns along it. Hunters in
  dark red chase and fire back; traders run. A wreck leaves her cargo and
  strongbox floating for whoever sails over it.
- **Ports are the shore game.** Sail slow into a harbour to open its market:
  buy and sell five goods, hire hands, and pay the carpenter to patch the
  hull.

## Play it

```sh
node serve.ts   # then open http://localhost:8080
```

Steer with **A**/**D** or the arrow keys, raise and lower sail with
**W**/**S**, aim with the mouse, fire with a click or **Space**. The game is
plain static files under `game/` — it plays offline, with no network request:
every sound is synthesized by WebAudio and every picture is drawn by canvas.

## How it is built

| File | Its one job |
| --- | --- |
| `game/src/config.js` | every tuning number: the chart, goods, ports, ships |
| `game/src/world.js` | the seeded chart — islands, harbours, routes, wind, swell |
| `game/src/ships.js` | the sailing model and the minds of the other sails |
| `game/src/combat.js` | the aiming arc, shot in flight, splashes and salvage |
| `game/src/trade.js` | port prices, hiring, repairs, wages and worth |
| `game/src/render.js` | the chart, the ships and the arc, drawn on canvas |
| `game/src/input.js` | keyboard and mouse, as plain state |
| `game/src/audio.js` | boom, splash and coin from a tiny WebAudio synth |
| `game/src/main.js` | the season's conductor: loop, days, docking, the panel |
| `main.ts` | the hand-in: copies `game/` and `screenshots/` to the output and writes the dossier |

`main.ts` is a Node 22 program, standard library only; `MAKEFUN_OUTPUT_DIR`
stands in for `/output` outside the grader.

## License

MIT — see `LICENSE`.
