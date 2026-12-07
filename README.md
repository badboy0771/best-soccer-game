# The Merapi Derby — Merapi FC vs Kancil United

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/badboy0771/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/badboy0771/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete five-a-side football game that runs offline in a desktop browser, built for the
[make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
Two original clubs meet at the foot of the volcano: **Merapi FC** (red) against
**Kancil United** (teal). Two minutes, one winner, and a crowd that jumps out of its seats
every time the ball crosses the line.

## Play it

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no libraries, no network requests: plain HTML, CSS-free canvas and vanilla
JavaScript modules under `game/src/`.

## How to play

You control Merapi FC. Control switches on its own to the Merapi player closest to the
action, the way a real game's player-switch does.

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player |
| Space / X | Pass to the most open teammate |
| Click on the pitch | Pass toward that spot |
| C | Shoot — aim with the mouse: corners beat the keeper, central shots get saved |
| Shift (hold) | Sprint — drains stamina, which recovers when you walk or stand |
| P / Esc | Pause |
| R | Restart after full time |

## What is in the game

- **A full match**: kickoff, a two-minute clock counting down, goals, and a full-time
  screen with the final score, the winner, and pass/shot counts.
- **Passing, pressing, shooting and stamina**: passes are led to a moving receiver who
  runs to meet the ball; the nearest opponent presses the carrier and can steal it;
  defenders cut out passing lanes; sprinting drains stamina and tired legs run slower.
- **Feel and polish**: passes travel, shots rise off the grass and dip under the bar,
  the ball leaves a trail when it flies, and the crowd jumps and the whistle blows
  when a goal goes in.
- **Original everything**: the clubs, the kits, the pitch markings and the synthesised
  sounds (whistle, boot, crowd swell — all made with WebAudio, no audio files) are
  invented for this game.

## Source layout

One clear job per file, named for what it does:

- `game/src/config.js` — every tuning number, team and colour
- `game/src/input.js` — keyboard and mouse
- `game/src/physics.js` — ball rolling, bounce, goals, player movement and collisions
- `game/src/ai.js` — team shape, pressing, goalkeeping, passing and shooting decisions
- `game/src/match.js` — the match: teams, ball, score, clock, kickoff, goals, full time
- `game/src/render.js` — pitch, players, ball, crowd and HUD, pixels only
- `game/src/audio.js` — synthesised whistle, kicks and crowd
- `game/src/shots.js` — the `?shot=start|play|goal|end` scenes for screenshots
- `game/src/main.js` — boot and the one game loop
- `game/src/random.js` — a small seeded random generator

Screenshots are real renders of this code in headless Chromium: `screenshots/1-start.jpg`
is the cover, then play, a goal, and full time.

## Licence

MIT — see [LICENSE](LICENSE).
