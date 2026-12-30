# Hearth Age openings

Every fresh standard start has a clear 4×4 Hearth, six civilian positions, construction space and a nearby route to all six resources. The map script still sets the coastline, rivers, hills and outer resource fields. Tournament maps mirror supply locations and amounts. Existing saves keep their original geography.

| Supply | Distance in tiles from the center of the Hearth | Use |
| --- | --- | --- |
| 4–6 sheep | 4–7 | 110 food each |
| 2 berry patches | 6–8 | Finite forage |
| Spring or riverbank | 5–9 | Persistent water |
| Timber | 6–10 to the first grove | 500 wood per tree, with a second grove farther out |
| 3–5 deer | 9–13 | 155 food each. Deer can bolt once when hunters approach |
| Stone | 8–12 | Persistent |
| Copper | 9–14 | Persistent |
| Gold | 10–14 | Persistent |

Select civilians and order them onto a bush, animal, tree, water source or outcrop. An animal remains harvestable after it falls. A group can spread to neighboring targets, and workers take a final partial load home when a site runs out. Timber cutting opens the felled tile for building and movement. A well requires an underground aquifer.

Nomad starts clear the Hearth and its huts. The handicap still applies, with enough wood, stone and copper reserved to afford the first Hearth. Its 25 population slots become available once construction finishes. Skirmish Army and Sovereign Hero players start with reinforcements on clear ground.

## Single-age island matches

There are no transport ships in the Hearth Age. A match capped at Age 1 adds shallow fords between disconnected starting shores on Twin Continents, Archipelago and Large Islands. Armies can wade across. Each connection follows a route with the least open water and uses existing land where possible. Imported scenarios and games that allow later ages retain their regular coastlines.

## Opening checks

The comparison uses commit `3af05e1` and the same seeds after the changes. Each entry counts starting positions, including opponents.

| Check | Tiny before | Tiny after | Larger before | Larger after |
| --- | ---: | ---: | ---: | ---: |
| All six resources reachable within 14 tiles | 7 / 1,000 | 1,000 / 1,000 | 22 / 3,400 | 3,400 / 3,400 |
| No food within 10 tiles | 730 | 0 | 2,671 | 0 |
| Resource inside the Hearth footprint | 582 | 0 | 1,743 | 0 |

Run all ten map scripts at maximum player count. Use seeds 1–50 on Tiny and 1–10 on Small through Gigantic. Measure straight-line distance from Hearth center to site center, excluding underground aquifers. For reachability, occupy all Hearth footprints and active hut walls, then flood walkable land from the tile beside the east entrance. A qualifying site must be outside the Hearth with an accessible north, south, east or west neighbor. The food count checks distance alone.

On the first simulation tick, all 1,000 Tiny starts had six visible resources, at least two berry patches, four sheep and three deer. For a separate delivery check, issue six individual gather orders at tick zero, one civilian per nearest resource type. Run Tiny seeds 1–50 on all ten scripts with AI disabled. All 3,000 first deliveries reached stock by tick 804 (40.2 seconds at 20 ticks per second).

Using those same seeds with 50% and 150% handicaps, 1,000 Nomad starts placed and completed a Hearth, and 1,000 Skirmish Army starts had no overlapping or obstructed spawns. The setup check cycled through the six game modes, including Sovereign Hero.

A wider check of fresh map generation covered 20,000 Tiny starts (seeds 1–1,000) and 34,000 larger starts (seeds 1–100), at maximum player count across all ten maps. All 54,000 had access to the six resources within 14 tiles by the same distance and walkability test. No resource occupied the Hearth footprint. A separate check on the three island scripts found land routes between the starting points for all 1,620 tested positions with single-age fords enabled.

Run the shorter regression suite locally with `npx vitest run tests/sim/opening_harvest.test.ts src/render/age1/units/herds.test.ts`.
