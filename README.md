# copper-ibis-5730

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/local-deviant/copper-ibis-5730/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/local-deviant/copper-ibis-5730/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Nusantara Derby** — 5v5 arcade soccer in the browser: Merapi United (red) vs Samudra City (blue) on a marked pitch with two goals, a live scoreboard and a match clock. Pass, press, sprint on stamina, charge your shots, and hear the crowd erupt when the ball crosses the line. A full match ends at full time with the result and scorers.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network requests, everything is drawn in code.

## Controls

- **WASD / arrows** — move (the ringed player is yours)
- **Space** — shoot; hold to charge power, aim with the mouse or toward the goal
- **X** — pass to the best teammate in your facing direction
- **Click** — pass toward that spot
- **Shift** — sprint (drains stamina, shown under your player)
- **Tab** — switch player · **P** — pause · **R** — restart · **M** — mute
- **Enter** — kick off · **1/2/3** — difficulty (Amateur / Pro / Legend) · **4/5/6** — match length (1 / 2 / 3 min)

## How it plays

- Real ball physics: grass friction, wall bounces, posts, and shots that rise with a shrinking shadow.
- Team AI: teammates open up space, opponents press the ball carrier, goalkeepers track the ball and dive at shots.
- Goals trigger a celebration — GOOOL! banner, confetti, and a jumping crowd — then a kickoff for the conceding team.
- Three difficulties change the opponents' speed, reaction, and shooting range.

---

<sub>Entered on [make.fun](https://make.fun/?ref=local-deviant&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>

