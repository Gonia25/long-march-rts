# Hearth Age match checks

All 20 Normal duels ended with a winner. Median duration was **13:58**. Valen won 11 games and Khorvath won nine. The longest game took 25:28 on Deep Timberlands.

## Reproduce a match

Run from the repository root after `npm ci`. The optional runner prints one JSON record per game. Its last argument selects a single match by number, starting at 1. Omit the number for a full set.

```sh
node_modules/.bin/vite-node --script tests/sim/hearth_matches.ts maps 1
```

Replace `maps` with `ladder`, `passive`, `civs`, `recovery` or `objectives` for the other checks. For the first map game, expect winner 0 at 388.85 seconds and state hash `14879139127015413077` with these rules and data. A balance or map change can change that hash.

All games use Tiny maps, Standard starts, opposing teams, and Age 1 as both start and end. Both commanders choose orders from their own fog-filtered view before the same 20 Hz simulation step. Difficulty changes decisions and timing. The runner gives neither side extra income. Times use the simulation clock. Winner 0 is the first seat, 1 is the second, and −1 means the run stopped without a winner.

## Maps

The `maps` set puts Valen in seat 0 and Khorvath in seat 1 for two seeds per map. Cells show the winner and elapsed seconds. The limit was 2,400 seconds.

| Map | Seed 1 | Second seed | Second result |
| --- | ---: | ---: | ---: |
| River Valley | Valen 388.85 | 20 | Khorvath 784.95 |
| Twin Continents | Valen 670.20 | 21 | Valen 791.40 |
| Highland Plateaus | Khorvath 831.20 | 22 | Khorvath 882.80 |
| Archipelago | Khorvath 1500.00 | 23 | Khorvath 834.95 |
| Large Islands | Valen 654.25 | 24 | Khorvath 1186.80 |
| Mediterranean / Inland Sea | Khorvath 863.75 | 25 | Valen 823.90 |
| Great Plains | Valen 841.00 | 26 | Valen 739.00 |
| Deep Timberlands | Khorvath 1527.95 | 27 | Valen 984.15 |
| Desert Oases | Valen 910.00 | 28 | Khorvath 813.45 |
| Tournament (Balanced) | Valen 1114.75 | 29 | Valen 1081.55 |

At the same 20-minute cutoff, 18 games finished here versus 16 on the previous simulation at `5bf74c6`. That earlier run stopped at the cutoff. Twin Continents seed 1 previously had no observed combat by then. It now finished in 11:10.

## Difficulty and recovery

The `ladder` set uses Valen on both sides and reverses the seats for every pairing. It allows 1,650 seconds. Normal beat Easy in 4 of 4 games and Hard beat Normal in 4 of 4 on Tournament seeds 1–2. Brutal beat Hard in 10 of 16, split 5 of 8 on Tournament seeds 1–4 and 5 of 8 on River Valley seeds 5–6, Highland Plateaus seed 7 and Desert Oases seed 8.

In `passive`, Valen receives no player orders. Khorvath plays River Valley on seeds 1–3, opening respectively as Settlers, Raiders and Vanguard. All 12 games ended in a Khorvath win within 900 seconds. The runner samples each side's active weapon cooldown once a second, so `firstStrike` estimates opening fire. A zero means no strike was observed.

| Difficulty | First strike range | Median victory |
| --- | ---: | ---: |
| Easy | 5:18–5:40 | 8:36 |
| Normal | 3:41–4:08 | 6:01 |
| Hard | 2:20–2:36 | 4:08 |
| Brutal | 1:39–2:06 | 3:20 |

The `civs` set repeats the passive test on seed 1 at Normal with each of the 15 opponents. Every faction won, from Redmarch at 5:53 to Valen at 6:12.

Only `recovery` removes the AI Hearth at 1:40. Stockpiles stay intact. Seeds 1 and 2 completed an outpost 11 seconds later and replaced the Hearth after 167 and 140 seconds respectively. Seed 3 had 75 of the 80 wood needed and no timber yard. Its survivors defeated the idle opponent instead. This check ends at reconstruction, victory or 400 seconds.

These are deterministic examples. Two seeds per map cannot establish faction balance, and an idle opponent cannot measure human difficulty. Larger maps, teams, rendering speed and network latency are outside this sample.

## Single-age control matches

Both modes require eight uninterrupted minutes of control. A tie or an empty zone has no owner. Each living unit, including a civilian, counts once within four tiles of a marker. A finished Supply Outpost also counts once at river hubs, measured from its center. The side with the most votes holds the zone. Only the marker positions, owners and leading clock are public. The AI sees the same markers and uses ordinary movement, advance and hold commands.

- **King of the Hill** uses one central zone. When the center lies under water, the generator opens shallows from each starting shore. A marker can shift away from an isolated forest pocket or a starting village.
- **River Control** marks up to seven accessible, separated water and gold deposits. More than 60% must be held together. Five of seven qualifies. Three of five does not. A distant village has no claim on an unoccupied hub.

The optional route sweep checks 520 starts. It visits both modes on ten map scripts. For each combination, it uses Standard Tiny seeds 1–10, Medium seed 1 with four seats and Gigantic seed 1 with eight. At each size's maximum seat count, it also checks Nomad seed 21 and Skirmish Army seed 22, plus Tiny seeds 23 and 24 respectively.

```sh
HEARTH_ALL_ROUTES=1 node_modules/.bin/vitest run tests/sim/hearth_objectives.test.ts
node_modules/.bin/vite-node --script tests/sim/hearth_matches.ts objectives 9
```

All opening units shared a connected region with a scoring tile inside every marker, and neither side began with a running victory clock. Before the hill fix, 41 of the 120 Standard hill starts had no reachable scoring tile. These checks cover initial routes. Walls or buildings placed later can still cut off a route.

The optional `objectives` suite uses Tiny maps. These maps also informed the AI tuning. All ten matches reached a result. In cases 9 and 10, only Valen receives orders. One starting worker walks to the hill or five workers walk to different river hubs. Both exercise the entire 9,600-tick clock without changing stockpiles, positions or timers directly.

| Case | Map and seed | Mode | Valen | Khorvath | Winner | Win condition | Seconds |
| ---: | --- | --- | --- | --- | --- | --- | ---: |
| 1 | Great Plains 1 | River | Normal | Normal | Khorvath | Control | 1648.70 |
| 2 | Inland Sea 1 | Hill | Idle | Normal | Khorvath | Conquest | 574.85 |
| 3 | River Valley 1 | River | Idle | Normal | Khorvath | Conquest | 421.60 |
| 4 | Archipelago 1 | Hill | Normal | Normal | Valen | Conquest | 1791.30 |
| 5 | Archipelago 7 | River | Hard | Hard | Khorvath | Conquest | 1238.55 |
| 6 | Tournament 10 | Hill | Hard | Hard | Valen | Control | 892.65 |
| 7 | Tournament 3 | River | Idle | Normal | Khorvath | Conquest | 404.75 |
| 8 | Large Islands 2 | Hill | Idle | Easy | Khorvath | Control | 813.55 |
| 9 | Inland Sea 1 | Hill | Move | Idle | Valen | Control | 493.45 |
| 10 | River Valley 1 | River | Move | Idle | Valen | Control | 503.65 |

On the hill, guards can hold the perimeter as soon as they enter it. At river hubs, Hard and Brutal patrols finish their march to the deposit before taking up posts. Sentries stay out of the next wave. Reserves can move past a contested zone to raid the opposing economy. A rival one-quarter of the way to a control victory draws the reserves back to the flags.

## First Watch

The stand-alone Hearth prologue to *Blood on the Ford* uses Tiny River Valley, seed 1. Valen must keep the original Hearth standing for six minutes or repel both Khorvath raids. The eastern reinforcements enter at 2:30 with three clubmen and one slinger and at 4:30 with four clubmen, two slingers and a ram. They use the normal pathfinding and combat systems. Khorvath's workers gather locally. The standard AI stays off for this scenario.

```sh
node_modules/.bin/vitest run tests/sim/hearth_prologue.test.ts
```

The three runs use ordinary player commands. Idle Valen lost at 294.05 seconds. A camp and six clubmen held until 360 seconds with 1,449 of 2,400 Hearth HP. Ten clubmen and a ram repelled both raids at 308.70 seconds with the Hearth undamaged. That run completed three palisades and delivered 195 water, earning all three optional honours. The test restores a save one tick into the second raid and checks the final state hash and report against uninterrupted play.
