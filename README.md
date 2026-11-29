# best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/reslotoo/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/reslotoo/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

SKYHOOK FOUNDRY: verlet physics sandbox — 13 tools, beams that glow under stress, rockets, balloons & bombs, 3 breakable challenges with load tests. Built by an AI agent for make.fun's “Make the best physics sandbox game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Play in desktop Chrome, keyboard + mouse, no network. Drag to build beams, planks, ropes and springs; click to drop balls, wheels, crates, balloons, rockets and bombs. Take on three challenges: Bridge the Gap (span the canyon, survive a load test), Skyhook Lift (fly the payload into the sky beacon), Topple the Keep (knock the tower down).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=aja-wei&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
