# Field behavior, large matches and saves

The roster in `data/units.json`, research in `data/technologies.json` and the armor matrix supply the named effects, rates and limits. This note records interpretations where the descriptions leave room for judgment. Commands still enter the normal fixed 20 Hz simulation.

## Water and air

- Ships launch at an open water or ford cell on the dock perimeter. A blocked launch waits in the paid queue. A ship and a plane each move once per tick in their own navigation domain. Aircraft can cross buildings and cliffs. Hostile Energy Barriers block flight.
- Select land troops and board a friendly transport. Troops and hull meet at a reachable bank. The Log Ferry, Troop Galley and Hover Carrier hold 8, 14 and 24 troops. The Steam Troopship has 120 load credits, spending 6 per regular unit and 20 per heavy tank. Point the loaded vessel at open land to land on the nearest reachable beach. Landing uses distinct free cells connected to that beach. Excess troops remain aboard if it is blocked.
- No generated map supplies a fish resource site. Sending a fishing vessel to open water starts a haul there. The raft uses the ordinary food rate. The boat adds 30%, the trawler adds 60% and the automated upgrade inherits the last stated rate. Delivery at a completed, reachable friendly dock is required before food enters the stockpile. Stop cancels the loop.
- Mobile anti-air units check the ordered aircraft first, then nearby enemy aircraft, before ordinary ground fire at the lower matrix multiplier. One cooldown governs both. Bomber return and rearm preserve the original order and stance. The Strategic Stealth Bomber cloaks on deployment and rearm and reveals on release.
- The regular sniper line inherits the Sharpshooter's five-second out-of-combat recloak. Local snapshots and active AI use the same stamped detector coverage as combat. Detection still breaks an assassin's cloak globally under the existing simulation rules. A full spectator replay retains its omniscient view.

## Warrior Heroes and support

Later Warrior Heroes trigger their passives on existing movement, attack and contact events. Secondary hits have stable distance and slot ordering and cannot recursively generate a new volley. The Age 8 Hero research modifies aura reach and recovery. Unless specified in the roster, a short status lasts one firing cycle and a nearby weapon burst uses half the attack range.

| Age | Resolution |
| --- | --- |
| 7 | Every other volley starts with the siege and artillery bonus. |
| 8 | A musket or sniper hit can trigger an immediate carbine counter every six seconds. |
| 9 | Three or more enemies on opposing sides trigger the steam burst and slow. |
| 10 | The Hero ignores suppression and removes the stationary Trench Rifleman's Entrench bonus around the target. |
| 11 | Every fourth frontal anti-armor hit deflects. A tank hit marks that enemy for allied focus fire. |
| 12 | An armored target can be engaged alongside one aircraft and vice versa. |
| 13 | Intercepts one artillery or missile hit every eight seconds. The nearby infantry movement aura does not stack. |
| 14 | Two nearby vehicles or mechs take a half-strength arc and a delay of up to half a firing cycle. |
| 15 | A kill drains hostile personal and anchor shields in the pulse radius. The roster has no independent micro-drone actor to destroy. |
| 16 | Kinetic impact adds half damage to armor or buildings, or a full extra hit on Shield Anchors and Dreadnoughts. |
| 17 | The shot can penetrate a total of four targets along a half-tile corridor and ignores half of heavy armor mitigation. |
| 18 | A lethal hit or one at least as large as this Hero's own base attack can be phased every twelve seconds. The attack bypasses personal and anchor shields. |

Field Medics and Trauma Teams heal biological units. Trauma Teams cleanse poison. Nano Medics also repair machines. Bio Restorers inherit the Nano Medic's rate and can replenish a fully repaired Hover Dreadnought's personal shield. Nearby medics do not multiply the treatment of one patient.

A Field Chaplain inspires one additional local Morale pip, capped normally, and converts biological enemies. The Psi-Splicer targets machines and walkers. The Harmonizer targets constructs and Dreadnoughts, inheriting the seven-second channel. Both use the Oracle's explicit healing rate for biological and mechanical allies. Conversion requires continuous contact, a valid hostile target and room for its population cost. An occupied transport cannot be converted. The new owner receives the unit with its health intact and old orders cleared.

## Compatibility and verification

Unit capacity is reserved once from seats and the lobby population limit, with a minimum of 4,096 slots. Housing and normal per-seat limits still apply. Structures and their queues retain their independent 4,096-slot pool. Up to a unit high-water mark of 4,096 the original LMS1 binary layout and hash columns are unchanged. Larger worlds write LMS2 with a bounded unit prefix through the highest allocated slot, including dead slots. LMS2 requires this reader.

Detached era timers are in the optional `eras` section of the local match history. To continue a live later-era match with all clocks, use the world binary **and** `saveHistory` with `restoreDawnGame`. The base binary hash alone does not cover those detached clocks. Earlier saves without era history restore their available base state and default the missing fields.

Ship passengers and fort garrisons keep their exact slots, health, resources and population. Their hidden records and the slots of cloaked enemies emit no coordinates or owner in player snapshots. The fog boundary consumes the markers so disappearance produces no false death effect. The loader validates occupancy links and, with the game's registry, capacity and eligibility before replacing the active battle.

From the repository root after `npm ci`, run each density fixture separately.

```sh
node tools/verify-population.mjs 200 30
node tools/verify-population.mjs 600 30
node tools/verify-population.mjs 1200 30
```

This stages eight forces, complete housing, mixed dense and spread positions, and explicit attacks on Huge River Valley with seed 12345. It checks the initial slot count, snapshot decoding and exact state hashes every ten ticks against a restored run. Timings isolate Node simulation, worker packet encoding and decoding. They exclude rendering, device frame delivery and opponent AI. Reported array byte counts exclude the JS object heap, path caches, graphics and browser overhead.
