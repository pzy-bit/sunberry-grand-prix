# sunberry-grand-prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/pzy-bit/sunberry-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/pzy-bit/sunberry-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Sunberry Grand Prix.** A complete, original kart racer that plays offline in a desktop browser from static files. Eight karts line up on a painted grid — you start fifth — and race three laps of Sunberry Circuit's orchard hairpins or the lantern-lit Moonharbor Loop, past grandstand bunting, a pond, tents and sunberry trees.

Item boxes hand out position-weighted pickups, so the leader draws defence and the tail draws comebacks: Turbo Tonic for a fizzy burst of speed, Bubble Guard to bounce one hit away, a Seeker Acorn that homes in on the kart ahead, and a Jam Slick to drop behind you. Hits spin a kart exactly once. Hold SHIFT through a corner to drift — sparks turn blue, then orange — and release for a mini-turbo; boost pads, sun tokens and the inside line all reward a racing line worth learning, while grass and mud punish the greedy one. A lap counter, live standings, a minimap, a speedometer and synthesized engine audio keep the race readable at a glance, and the finish gantry is yours to cross first.

Arrows or WASD drive, SHIFT drifts, SPACE uses an item, P pauses, R restarts, M mutes; the mouse selects a circuit, starts the race, steers by holding a side and fires items from the item slot. No network requests and no assets: every tree, tent, kart and acorn is drawn by the game's own code.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. To build the hand-in dossier: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7crjabkc&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
