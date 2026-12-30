# [WORKING TITLE: LONG MARCH] — Complete Game Design Document (Build-Ready)

> **Working Title Notice**: `LONG MARCH` is a placeholder working title for Daniel to rename freely. All other names, mechanics, and values are final, numeric, and synchronized 1:1 with the 13 JSON files in `/data/`. Zero TBDs. Public repo: `https://github.com/Gonia25/long-march-rts`.

---

## 1. Vision & Design Pillars

**[WORKING TITLE: LONG MARCH]** is an original, free **3D WebGL2 isometric real-time strategy (RTS)** game in TypeScript + Three.js running on desktop browsers and **iPad/iPhone Safari** as an offline-capable **PWA** hosted free on GitHub Pages. It captures everything that makes *Empire Earth (2001)* unforgettable—massive **600-default / 1,200-max populations**, **18 ages from Hearth to Singularity**, **infinite capped mineral/water/farm sites alongside depleting forests**, **15 impactful 100-point civilizations + Custom Civ Builder**, **Warrior Heroes in every Age**, **Priests & Calamity Seers**, and **far strategic zoom-out**—paired with touch-first iPad controls, zero hard unit caps, and crisp graphic-defined realism.

---

## 2. The 18-Age Monotonic Ladder (6 Eras × 3 Ages)

**Monotonic Line Guarantee**: No unit line ever ends or disappears. Every line that unlocks in Age $N$ continues unbroken through Age 18, evolving into its intuitive era equivalent (e.g., *Clubman → Legionary → Grenadier → Exo-Breacher*; *Slinger → Bow → Musketeer → Rifleman → Lattice Construct*; *Scout Rider → Cataphract → Lancer → Armored Car → AP Tank → Hover-Dreadnought*; *Spiked Ram-Cart → Ram → HE Tank → Siege Titan*). Advancing an Age requires 2 buildings of the current Age and grants **+10% damage per Age lead** (cap +40%) and **-8% damage taken** (cap -32%).

| Age | Name | Era | Cost (F/W/Wd/S/G/C) | Time(s) | Target | Lines Avail | Headline Unlocks |
|---:|---|---|---|---:|---:|---:|---|
| 1 | **Hearth Age** | Era I: Dawn | Free | 0 | 0m | 7 | Campfires, flint tools, foraging/hunting, depleting forests, Timber Yard, first wells, and wood-framed Spiked Ram-Carts. |
| 2 | **Flint Age** | Era I: Dawn | 350F / 150W / 200Wd / 100S | 35 | 4m | 11 | Flint Spearmen, Shortbowmen, Aquifer Wells, Stone Walls, Watchtowers, River Docks, Fishing Rafts & Transports. |
| 3 | **Smelt Age** | Era I: Dawn | 500F / 250W / 300Wd / 150S / 100G / 150C | 45 | 8m | 13 | Copper smelting, Copper Axemen, Copper-Axled War-Carts, War Stables (Scout Riders), and Copper-Prow Galleys. |
| 4 | **Alloy Age** | Era II: Antiquity | 700F / 350W / 400Wd / 200S / 250G / 300C | 55 | 13m | 17 | Mercenary Guild (Veiled Blade assassin, no hard cap), Grand Academy, War Crucible, Alloy Phalanx, Horse Archers, Catapults. |
| 5 | **Banner Age** | Era II: Antiquity | 900F / 450W / 500Wd / 300S / 400G / 450C | 60 | 18m | 18 | Banner Legionaries, Cataphracts, Battering Rams, Field Clinics, Heavy Quadriremes, Grand Aqueduct Wonder. |
| 6 | **Bastion Age** | Era II: Antiquity | 1150F / 550W / 650Wd / 450S / 550G / 550C | 65 | 23m | 18 | Bastion Forts, Greatswords, Lancers, Crossbows, Trebuchets, and Warrior & Strategist Heroes. |
| 7 | **Matchlock Age** | Era III: Powder & Sail | 1400F / 700W / 800Wd / 500S / 750G / 750C | 70 | 28m | 19 | Matchlock Arquebusiers, Halberdiers, Field Bombards, Galleons, and Hitman Branch (Apothecary Poisoner vs Silenced Marksman). |
| 8 | **Flintlock Age** | Era III: Powder & Sail | 1700F / 850W / 950Wd / 600S / 950G / 950C | 75 | 33m | 21 | Flintlock Musketeers, Cuirassiers, Dragoons, regular-tree Stealth Sharpshooters, Field Medics, Frigates. |
| 9 | **Steam Age** | Era III: Powder & Sail | 2000F / 1100W / 1100Wd / 750S / 1150G / 1300C | 80 | 38m | 22 | Breech-Loader Riflemen, Gatling Teams, Steam Ironclads, Steam Pumps, and industrial composites. |
| 10 | **Trench Age** | Era IV: Mechanized | 2400F / 1400W / 1200Wd / 900S / 1400G / 1700C | 85 | 43m | 26 | Power Plants, Armored Cars, Assault Tanks, Mobile Flak, Biplane Fighters & Bombers, Submarines, Venom/Contract Hitmen. |
| 11 | **Blitz Age** | Era IV: Mechanized | 2800F / 1700W / 1400Wd / 1100S / 1700G / 2200C | 90 | 48m | 27 | Blitz AP Tanks, Bazooka AT Squads, Dive Bombers, Aircraft Carriers, Battleships, Radar Arrays, Tactical Snipers. |
| 12 | **Jet Age** | Era IV: Mechanized | 3300F / 2100W / 1600Wd / 1300S / 2100G / 2800C | 95 | 53m | 29 | M16/AK Assault Marines, Main Battle Tanks, Supersonic Jets, Attack Helicopters, Stinger AA, Aegis Destroyers, Strategic Silos. |
| 13 | **Silicon Age** | Era V: Cybernetic | 3900F / 2600W / 1900Wd / 1600S / 2600G / 3500C | 100 | 58m | 29 | Exo-Troopers, Sensor Drones, Stealth Bombers, Supercarriers, and Bio-Nanite / Phantom Saboteurs (vehicle/mech detonators). |
| 14 | **Neural Age** | Era V: Cybernetic | 4600F / 3200W / 2200Wd / 2000S / 3200G / 4400C | 105 | 63m | 30 | Cyber Foundry, Autonomous Assault Walkers, Neural Railgun Tanks, Rail-Snipers, Tilt-Rotor Gunships, Nano-Medics. |
| 15 | **Lattice Age** | Era V: Cybernetic | 5400F / 3900W / 2600Wd / 2500S / 3900G / 5400C | 110 | 68m | 30 | Lattice War-Constructs, Swarm Titans, Plasma Mortars, Drone Subs, Directed-Energy AA. |
| 16 | **Orbital Age** | Era VI: Transcendence | 6400F / 4800W / 3100Wd / 3200S / 4800G / 6600C | 115 | 74m | 30 | Orbital Drop-Gunships, Grav-Skimmers, Orbital Shield Anchors, Singularity / Void Saboteurs, Orbital Tether Wonder. |
| 17 | **Stellar Age** | Era VI: Transcendence | 7600F / 5800W / 3700Wd / 4000S / 5800G / 8000C | 120 | 80m | 30 | Stellar Hover-Dreadnoughts, Siege Titans, Relativistic Siege Cannons, Phase Snipers, Void Interceptors. |
| 18 | **Singularity Age** | Era VI: Transcendence | 9200F / 7200W / 4500Wd / 5200S / 7200G / 9800C | 135 | 87m | 30 | Singularity Avatars, Singularity Colossi, Singularity Core Wonder (5-minute Ascendance Victory). |

---

## 3. Six-Resource Economy System (Food, Water, Wood, Stone, Gold, Copper)

Like Empire Earth, **mines, quarries, wells, springs, and Farms hold 300,000 units (effectively infinite)** with strict per-site Civilian caps (driving territory control), while **Forests (Wood, ~500/tree) and early Hunts/Forage Groves deplete** naturally. Every resource stays vital through Age 18.

| Resource | Depletion Rule | Site & Worker Cap | Base Rate | Era I–II | Era III–IV | Era V–VI |
|---|---|---|---:|---|---|---|
| **Food** | Hunts/Forage deplete (400-600/patch); Farms are infinite (300,000) | Depleting Hunts & Forage Groves (early) -> Infinite Farm Plots around Granary Silo (8 max) -> Bio-Vats (Era V+) | 0.65/s | Wild game, berries, grain farms — trains Civilians and biological armies. | Mechanized agriculture & military rations — fuels troops and crews. | Bio-Mass & Organic Feedstock — grows neural wetware, clone/synth cores, bio-reactors. |
| **Water** | Infinite (300,000) with per-site Civilian cap | Riverbanks / Springs (6 max) & Aquifer Wells (4-6 max) | 0.6/s | Fresh drinking water & hydration — trains low-tier soldiers, slingers, and archers. | Steam boiler feedwater, industrial coolant & hydrogen fuel — powers engines, tanks, aircraft. | Cryo-Coolant & Fusion Deuterium — cools plasma conduits, railguns, orbital reactors. |
| **Wood** | DEPLETES tree by tree (~500 Wood per tree; pathing-limited workers; Timber Yard drop-off) | Forests (depleting trees, ~500 Wood each) -> Bio-Polymer Timber Plantations (Era V+ optional regrow tech) | 0.62/s | Timber frames, early buildings, bows, spears, Spiked Ram-Carts, ships, siege frames. | Seasoned lumber, shipyards, crates, gunstocks, trench bracing, synthetic cellulose. | Engineered Carbon-Composites & Bio-Polymers — lightweight stealth hulls, drone airframes, habitat linings. |
| **Stone** | Infinite (300,000) with per-site Civilian cap | Surface Stone Quarries (6 max) | 0.55/s | Flint & granite — walls, towers, foundations, stone spikes, castles. | Masonry & Reinforced Concrete — bunkers, airfields, flak batteries. | Ceramic-Composite Armor & Orbital Shield Anchors — hardened silos, singularity foundations. |
| **Gold** | Infinite (300,000) with per-site Civilian cap | Exposed Gold Veins (6 max) | 0.5/s | Precious ore & wealth — buys cavalry, mounted archers, mercenaries, assassins, heroes. | Sovereign currency & precision alloys — elite troops, officers, aircraft, warships. | Ultra-conductive micro-circuitry & sovereign reserve — stealth optics, AI cores, orbital avatars. |
| **Copper** | Infinite (300,000) with per-site Civilian cap | Malachite & Copper Seams (6 max) | 0.55/s | Native copper & mineral ore — economy upgrades, alloy weapons, war-cart axles, siege fittings. | Industrial metallurgy, wiring & munitions — cannons, tanks, engines, factories, power grids. | Superconductors, plasma coils & quantum interconnects — mechs, drones, orbital weapons. |

### Drop-Off Efficiency Bonus (Populated Hubs within 4 Tiles)
| Drop-Off Structure | Populated Civilians | Load (Base 15) | Bonus | Max Radius |
|---|---:|---:|---:|---:|
| Supply Outpost | 0 | 15 | +0% | 4 tiles |
| Regional Hub | 10 | 19 | +25% | 4 tiles |
| Home Base (Tier 2) | 25 | 23 | +50% | 4 tiles |
| Grand Home Base (Tier 3) | 50 | 30 | +100% | 4 tiles |
| Granary Silo (Improved) | 8 | 19 | +25% | 4 tiles |
| Timber Yard (Improved) | 6 | 19 | +25% | 4 tiles |

### Pacing Math (6-Resource Economy)
- 6 starting Civilians gather ~215 res/min; continuous Civilian training reaches 18 Civilians by 3:30 (~650 res/min), cleanly funding **Age 2 (Flint Age, 800 total res)** around **4:00**.
- Age-1 **Spiked Ram-Cart** costs `40F / 35Wd / 20S` (wood frame + chiseled flint spikes).
- Full 1→18 match runs ~87 min at Standard (1.0x) or ~64 min at Fast (1.35x); bracketed 3- or 6-age lobbies run 25–40 min.

---

## 4. Expansive Civilizations (15 Original Civs + 100-Point Custom Civ Builder)

Every civilization is built on a balanced **100-point Empire Earth-style bonus budget** from `/data/civ_bonus_pool.json` (27 economy & military bonuses with escalating category costs: 1st = base, 2nd = +5, 3rd = +12, 4th+ = +20), paired with **1 of 6 distinct regional architecture sets** (*Hearth-Timber*, *Ashlar-Imperial*, *Steppe-Nomad*, *Maritime-Brass*, *Obsidian-Industrial*, *Luminous-Cyber*), flag emblem, and **1 signature flavor perk** while keeping shared unit rosters. Players can also build their own custom civilization in the Lobby (**Custom Civ Builder**).

| ID | Civilization | Region | Architecture | Pts | 100-Point Bonus Package | Signature Perk | Playstyle |
|---|---|---|---|---:|---|---|---|
| `civ_valen` | **Valen Riverfolk** | Riverlands | Hearth-Timber | 100 | eco_water_20, eco_food_20, mil_navy_hp_25, mil_ranged_rng_15, eco_build_time_20 | Aquifer Mastery: Wells hold +2 extra Civilians and River Docks heal nearby ships (+10 HP/s). | River/water dominance, fast early food-water boom, lethal long-range bow/gun lines and naval control. |
| `civ_khorvath` | **Khorvath Iron-Clans** | Highland Ridges | Obsidian-Industrial | 100 | eco_copper_20, eco_stone_20, mil_siege_atk_25, mil_cav_hp_20, eco_bldg_hp_25 | Reinforced Chassis: Spiked Ram-Carts, Siege, and Tanks gain +15% armor vs arrow/ballistic fire. | Relentless armored push and siege steamroller backed by fortified stone/copper ridge hubs. |
| `civ_solari` | **Solari Concord** | Sun Plains | Ashlar-Imperial | 100 | eco_gold_20, eco_ageup_cost_15, mil_inf_hp_20, mil_priest_energy_25, eco_conv_resist_40 | Imperial Treasury: Populated Home Bases reach +100% drop-off at 40 Civilians instead of 50. | Fast-Age economic powerhouse that races ahead in Ages to exploit cross-age damage leads. |
| `civ_vargos` | **Vargos Steppe-Horde** | Open Steppes | Steppe-Nomad | 100 | mil_cav_spd_15, mil_cav_atk_20, eco_food_20, mil_ranged_atk_20, mil_hero_hp_25 | Nomad Raid: Mounted units & Skimmers pillage +10 Gold whenever they destroy an enemy building. | Hyper-mobile cavalry, horse-archer, armored-car, and hover-skimmer raiding juggernaut. |
| `civ_mireth` | **Mireth Shadow-Syndicate** | Coastal Marshes | Maritime-Brass | 100 | mil_merc_cost_20, eco_gold_20, mil_ranged_rng_15, mil_inf_cost_15, eco_water_20 | Black Ledger: War Crucible Assassin upgrades (Shadow Stride, Swift Footwork, Twin Strike) cost 25% less. | Full-Assassin, Hitman, and Saboteur specialist funded by elite Gold/Water economy. |
| `civ_alder` | **Alderwood Wardens** | Deep Timberlands | Hearth-Timber | 100 | eco_wood_20, mil_ranged_atk_20, mil_ranged_rng_15, eco_build_time_20, mil_inf_hp_20 | Living Forest: Trees yield +20% extra Wood (600/tree) and Archers/Riflemen gain +1 vision. | Wood-rich early aggression, devastating archer/musketeer/sniper volleys, fast forward bases. |
| `civ_drakkar` | **Drakkar Sea-Reavers** | Northern Fjords | Maritime-Brass | 100 | mil_navy_hp_25, mil_navy_cost_20, eco_wood_20, mil_inf_atk_20, mil_hero_hp_25 | Coastal Raiders: Naval Transports move +20% faster and unload units instantly on shorelines. | Island & sea supremacy paired with ferocious amphibious shock-infantry and Hero landings. |
| `civ_bastion` | **Aurelian Bastion** | Mountain Citadels | Ashlar-Imperial | 100 | eco_stone_20, eco_bldg_hp_25, mil_siege_rng_15, mil_inf_hp_20, eco_conv_resist_40 | Unbroken Ramparts: Watchtowers & Bastion Forts gain +2 attack range and +2 stealth detection. | Impenetrable defensive turtle with massive artillery counter-battery fire and anti-stealth grids. |
| `civ_ferrum` | **Ferrum Combine** | Industrial Basins | Obsidian-Industrial | 100 | eco_copper_20, mil_cav_atk_20, mil_air_atk_20, eco_build_time_20, mil_siege_atk_25 | Mass Production: Armor Foundries and Airfields train vehicles & aircraft 15% faster. | Mid-to-late Mechanized titan dominating Age 10-12 tank columns, artillery, and air raids. |
| `civ_zephyria` | **Zephyrian Sky-Guild** | Wind Spires | Maritime-Brass | 100 | mil_air_atk_20, eco_copper_20, eco_gold_20, mil_cav_spd_15, mil_hero_hp_25 | Sky Masters: Airfields hold 8 aircraft slots instead of 6, and Observation Balloons/Drones cost 30% less. | Vision control and overwhelming air superiority from Age 10 Biplanes to Age 17 Void Interceptors. |
| `civ_kemet` | **Oakhaven Mystics** | Sacred Oasis | Ashlar-Imperial | 100 | mil_priest_energy_25, eco_gold_20, eco_water_20, eco_conv_resist_40, eco_bldg_hp_25 | Sanctified Ground: Grand Academy Calamity Shield radius expands from 16t to 22t. | Priest conversion, Prophet calamity mastery, and unshakeable conversion/calamity defense. |
| `civ_nexus` | **Helios Lattice** | Silicon Arcologies | Luminous-Cyber | 100 | mil_mech_hp_20, eco_copper_20, eco_ageup_cost_15, mil_ranged_atk_20, eco_build_time_20 | Hyper-Grid: Power Plants generate +25% extra Grid Power and Cyber Foundries cost 20% less. | Late-game Cybernetic & Transcendence monster rushing into Walkers, Swarm Titans, and Colossi. |
| `civ_redmarch` | **Redmarch Legion** | Iron Frontier | Obsidian-Industrial | 100 | mil_inf_cost_15, mil_inf_atk_20, mil_inf_hp_20, eco_food_20, mil_siege_rng_15 | Endless Ranks: War Camps train infantry 15% faster and Dwellings cost 20% less Wood. | Massive 600-1200 pop infantry swarms backed by relentless long-range artillery. |
| `civ_dunes` | **Sirocco Caravaners** | Arid Oases | Steppe-Nomad | 100 | eco_water_20, eco_gold_20, mil_cav_spd_15, mil_merc_cost_20, eco_ageup_cost_15 | Oasis Network: Tribute tax to allies is 0%, and Supply Outposts cost 30% less. | Team-game economic broker, rapid desert expansion, fast cavalry & mercenary strikes. |
| `civ_aether` | **Aether Sovereign** | Orbital Spires | Luminous-Cyber | 100 | mil_hero_hp_25, mil_mech_hp_20, mil_air_atk_20, eco_gold_20, mil_siege_rng_15 | Apex Command: Warrior Heroes deal +20% damage to structures and respawn/train 25% faster. | Hero-led elite combined-arms strikes transitioning into Orbital Gunships and Singularity Colossi. |

---

## 5. Population (200–1,200, Default 600), Morale, Power Grid & Zero Hard Caps

- **Population Cap per Player**: Lobby setting **`200 / 400 / 600 / 800 / 1000 / 1200`**, **DEFAULT `600`** (Empire Earth scale!). Each Dwelling grants **+20 Pop** (Home Base starts with 25 Pop).
- **Zero Other Hard Caps**: There are **no hard unit caps and no hard building caps** on anything (Assassins, Heroes, Mercenaries, Airfields, Silos, Wonders). Everything is balanced strictly by resource cost, population, cooldowns, and counters.
- **Morale Aura**: Dwellings within 14 tiles of a Home Base grant **+1 Morale** each (max 5 Morale = **-40% incoming damage**).
- **High-Ground**: Uphill ranged fire takes **-20% damage**; uphill units gain **+1.0 range** & unobstructed downhill vision.
- **Power Grid (Age 10+)**: Powered turrets, Radar, Cyber Foundries, Silos, and Shield Anchors draw from Power Plants; Low Power halves turret fire rate & Radar range.

---

## 6. Complete Building Roster (34 Buildings — Zero Hard Caps)

All values match `/data/buildings.json` exactly. Includes **Timber Yard** (Wood drop-off & forestry), **Hearth Sanctuary** (Temple for Priests & Calamity Seers), **Grand Academy** (Economy/Gathering/Building/Civic techs & 16t Calamity Ward), and **War Crucible** (Special armor/attack/speed/detection & Assassin mastery upgrades).

| ID | Name | Age | Cat | Cost (F/W/Wd/S/G/C) | HP | Build(s) | Size | Pop | Function |
|---|---|---:|---|---|---:|---:|---|---:|---|
| `home_base` | **Home Base** | 1 | civic | 220Wd / 250S / 80C | 2400 | 60 | 4x4 | 25 | Central command structure. Trains Civilians & Heroes, researches Age-Ups, accepts all 6 resource drop-offs. Populate up to 50 Civilians (+2% drop-off per Civilian, max +100% within 4 tiles). Projects Morale aura (up to 5 Dwellings). |
| `supply_outpost` | **Supply Outpost** | 1 | economic | 80Wd / 100S / 30C | 900 | 28 | 2x2 | 10 | Forward resource drop-off for all 6 resources. Upgrades to Regional Hub (10 Civilians, +25% bonus) or Home Base. |
| `granary_silo` | **Granary Silo** | 1 | economic | 40F / 90Wd / 60S / 20C | 850 | 25 | 2x2 | 0 | Food drop-off & Farm hub (up to 8 infinite Farm Plots). Populate 8 Civilians for Improved Silo (+25% Food per load). |
| `timber_yard` | **Timber Yard** | 1 | economic | 85Wd / 45S / 15C | 800 | 22 | 2x2 | 0 | Wood drop-off built beside forests. Populate 6 Civilians for Improved Timber Yard (+25% Wood per load). Researches Forestry & Bio-Polymer upgrades. |
| `farm_plot` | **Farm Plot** | 1 | economic | 15W / 45Wd | 250 | 12 | 2x2 | 0 | Infinite Food plot (300,000 capacity), worked by 1 Civilian. Evolves visually to Mechanized Farm (Age 9) & Hydroponic Dome (Age 13). |
| `dwelling` | **Dwelling** | 1 | civic | 55Wd / 30S | 400 | 16 | 2x2 | 20 | Adds +20 Population capacity (scales cleanly to 600-1200 pop!) AND grants +1 Morale (-8% dmg taken, max 5 = -40%) inside a Home Base's 14-tile Morale aura. |
| `water_well` | **Aquifer Well** | 2 | economic | 40Wd / 80S / 25C | 550 | 20 | 2x2 | 0 | Built on inland groundwater nodes. Infinite Water site for 4 Civilians (6 after Steam Pumps in Age 9). |
| `sanctuary` | **Hearth Sanctuary** | 1 | support | 40F / 40W / 90Wd / 80S | 900 | 28 | 3x3 | 0 | Trains the Mystic Support line (Hearth Shaman -> Temple Oracle -> Field Chaplain -> Psi-Splicer -> Singularity Harmonizer) with healing and unit conversion powers. |
| `field_clinic` | **Field Clinic** | 5 | support | 80F / 80W / 80Wd / 100S / 40G / 40C | 900 | 32 | 3x3 | 0 | Passively heals friendly biological units within 10 tiles (+6 HP/s). Upgrades to Nano-Repair Hub (Age 14, also repairs machines). |
| `research_hall` | **Grand Academy** | 4 | economic | 100F / 60W / 140Wd / 160S / 90G / 120C | 1100 | 38 | 3x3 | 0 | Academy/University-equivalent for Economy, Gathering, Building, and Civic technologies. Each Academy speeds research by +10% (diminishing returns above 3). |
| `war_crucible` | **War Crucible** | 4 | military | 80F / 60W / 120Wd / 140S / 140G / 140C | 1300 | 36 | 3x3 | 0 | Special Upgrades Foundry: houses global armor/attack/speed upgrades, cheap Keen Watch detection, and carried-over Assassin/Hitman/Saboteur mastery upgrades (Shadow Stride, Swift Footwork, Twin Strike -> Contagion/Piercing/Dual-Charge). |
| `power_plant` | **Power Plant** | 10 | economic | 150W / 100Wd / 180S / 80G / 260C | 1300 | 35 | 3x3 | 0 | Generates +100 Grid Power for Era IV-VI powered turrets, radar, shield anchors, cyber fabs. Upgrades to Fusion (+220) & Antimatter (+400). |
| `war_camp` | **War Camp** | 1 | military | 40F / 20W / 110Wd / 60S | 1100 | 28 | 3x3 | 0 | Trains Shock Infantry, Pierce/Anti-Armor Infantry, Gun/Energy Infantry (Age 7+), Medics, Suppression/MG Teams, and AA Infantry. Houses direct unit-line upgrades. |
| `sling_grounds` | **Sling Grounds** | 1 | military | 30F / 20W / 100Wd / 50S | 950 | 26 | 3x3 | 0 | Trains Archers (Age 1-6), Trail Scout / Detector line (Age 1-18), and the regular-tree Stealth Sniper line (Age 8-18). Houses ranged/recon line upgrades. |
| `cartwright_pit` | **Cartwright Pit** | 1 | military | 40F / 120Wd / 80S / 25C | 1050 | 30 | 3x3 | 0 | Trains wood-framed Spiked Ram-Cart (Age 1), Assault Siege/HE Tank line, and Ranged Artillery line (Catapult -> Plasma Mortar -> Relativistic Cannon). Houses siege/artillery upgrades. |
| `dockyard` | **River Dock** | 2 | military | 40F / 40W / 140Wd / 80S / 30C | 1200 | 32 | 3x3 | 0 | Shoreline naval hub. Trains Fishing Vessels, Transports, Light Warships, Capital Warships, Submarines, and Carriers. Houses naval line upgrades. |
| `corral_stables` | **War Stables** | 3 | military | 60F / 30W / 130Wd / 60S / 50G / 20C | 1150 | 30 | 3x3 | 0 | Trains Cavalry -> Armored Car -> AP Tank line (Age 3-9; shifts to Armor Foundry in Age 10+) and Ranged Cavalry -> Grav-Skimmer line. Houses cavalry/mobility upgrades. |
| `mercenary_guild` | **Mercenary Guild** | 4 | military | 60F / 50W / 140Wd / 120S / 180G / 60C | 1250 | 36 | 3x3 | 0 | Unlocks in Age 4 with NO hard unit caps. Trains the Assassin -> Hitman (Poisoner OR Marksman branch at Age 7) -> Saboteur (Age 13+) lines and Era Raider specialists. |
| `armor_foundry` | **Armor Foundry** | 10 | military | 120W / 140Wd / 220S / 140G / 320C | 1800 | 42 | 4x4 | 0 | Trains Armored Cars -> AP Tanks -> Hover-Dreadnoughts, HE Assault Tanks, and Mobile AA vehicles. Houses armor upgrades. |
| `airfield` | **Airfield** | 10 | military | 140W / 160Wd / 240S / 160G / 340C | 1600 | 45 | 4x4 | 0 | Trains & rearms Fighters, Bombers, and Attack Helicopters / Orbital Gunships (6 hangar slots per Airfield; build unlimited Airfields). Houses air upgrades. |
| `cyber_foundry` | **Cyber Foundry** | 14 | military | 150F / 200W / 180Wd / 260S / 240G / 480C | 2200 | 50 | 4x4 | 0 | Requires 30 Grid Power. Trains Heavy Mech Walkers, Swarm Titans, Singularity Colossi, and Singularity Avatars. Houses cyber/mech upgrades. |
| `stone_wall` | **Stone Wall** | 2 | defense | 5Wd / 15S | 600 | 5 | 1x1 | 0 | Tap-and-drag wall line placement. Auto-upgrades by Era (Stone 600 -> Masonry 1200 -> Concrete 2200 -> Energy Barrier 3800 HP). |
| `wall_gate` | **Reinforced Gate** | 2 | defense | 30Wd / 50S / 15C | 1100 | 12 | 3x1 | 0 | Wide 3-tile auto-opening friendly gate preventing pathing jams. |
| `watchtower` | **Watchtower** | 2 | defense | 40Wd / 95S / 15C | 850 | 22 | 2x2 | 0 | Ranged defense (18 dmg, 7t range, 0 min range) + 9-tile Stealth Detection aura (12t with Keen Watch). Evolves to Gun/Laser Turret. |
| `citadel_fort` | **Bastion Fort** | 6 | defense | 140Wd / 440S / 120G / 140C | 3600 | 65 | 4x4 | 20 | Garrisonable stronghold (16 infantry, 11t detection aura, 14t with Keen Watch). |
| `flak_battery` | **Anti-Air Battery** | 10 | defense | 40W / 60Wd / 140S / 60G / 180C | 1100 | 26 | 2x2 | 0 | Dedicated Anti-Air turret (11t range, 2.25x vs Air). Evolves to SAM Site & Laser Point-Defense. |
| `radar_array` | **Radar Array** | 11 | defense | 60W / 80Wd / 160S / 120G / 240C | 1000 | 30 | 2x2 | 0 | Requires 20 Power. 18-tile Stealth Detection + 20s air/missile warning. |
| `strategic_silo` | **Strategic Silo** | 12 | superweapon | 400W / 250Wd / 800S / 600G / 1000C | 2800 | 90 | 4x4 | 0 | Requires 50 Power. Launches Tactical Warheads (180s CD, 25s visible warning, interceptable by Shield Anchors). |
| `shield_anchor` | **Orbital Shield Anchor** | 16 | defense | 250W / 200Wd / 600S / 350G / 550C | 2600 | 55 | 3x3 | 0 | Requires 60 Power. 12t dome absorbs 1800 dmg & intercepts 1 Strategic Warhead (45s recharge). |
| `wonder_grand_aqueduct` | **Wonder: Grand Aqueduct** | 5 | wonder | 400F / 600W / 600Wd / 1400S / 700G / 500C | 5000 | 150 | 5x5 | 0 | Global +25% Water & Food gather rate; triggers 10-min Wonder Victory if enabled. |
| `wonder_iron_spire` | **Wonder: Sovereign Citadel** | 8 | wonder | 500F / 400W / 800Wd / 1800S / 1000G / 900C | 6500 | 165 | 5x5 | 40 | +35% HP to all Walls/Gates/Towers & +1 global Morale. |
| `wonder_world_observatory` | **Wonder: Global Observatory** | 11 | wonder | 400F / 600W / 700Wd / 1400S / 1400G / 1600C | 5500 | 170 | 5x5 | 0 | Reveals enemy command/production buildings & doubles Radar radius. |
| `wonder_orbital_elevator` | **Wonder: Orbital Tether** | 16 | wonder | 800F / 1200W / 1200Wd / 2200S / 2000G / 2800C | 7500 | 180 | 5x5 | 60 | +200/min Gold & Copper; -30% Air/Orbital build time. |
| `wonder_singularity_core` | **Wonder: Singularity Core** | 18 | wonder | 2500F / 2500W / 2500Wd / 3500S / 3500G / 4500C | 10000 | 210 | 6x6 | 80 | Ultimate Age-18 Wonder: hold intact for 5 minutes for Singularity Ascendance Victory. |

---

## 7. Complete Unit Roster (151 Units Across 27 Regular Monotonic Lines + 18 Warrior Heroes)

All values match `/data/units.json` exactly.
- **Zero Minimum Range on All Archers & Ranged Infantry**: Every archer, slinger, crossbow, musketeer, rifleman, and sniper has `min_range_tiles: 0` (no Mangonel-style restriction).
- **18 Original Warrior Heroes (1 Per Age, Zero Strategist Heroes)**: Strategist/morale heroes are removed. Every Age 1–18 unlocks its own fighting **Warrior Hero** with a clever, memorable combat passive, priced at ~4.5× contemporary elite unit cost (40–58s train time, derived from Empire Earth's Warrior Hero ratio; *note: exact internal EE1 per-hero tables were not publicly verifiable and are derived from EE's ~4–6× ratio*).
- **Religion & Support**: **Mystic Priest** line (heal + unit conversion, countered by *Iron Will* Faith tech), **Calamity Seer** line (original calamities *Tremor, Blight, Ashfall, Gale, Ion Storm, Solar Flare* on 100 Energy / 60s CD, blocked by Grand Academy's 16t Calamity Ward), and **Scout → Observation Balloon → Orbital Recon Satellite** vision/detector line.

| ID | Name | Age | Line | Building | Cost (F/W/Wd/S/G/C) | Pop | HP | ATK | CD | Rng(Min) | Spd | Armor / Dmg | Counters / Countered By |
|---|---|---:|---|---|---|---:|---:|---:|---:|---|---:|---|---|
| `civilian` | **Civilian** | 1 | `civilian` | `home_base` | 50F | 1 | 55 | 4 | 1.6 | 0.8(0) | 3.4 | `light_bio` / `shock` | Unescorted siege // All military |
| `clubman` | **Clubman** | 1 | `shock_infantry` | `war_camp` | 40F / 15W / 10Wd | 1 | 90 | 11 | 1.4 | 0.9(0) | 3.6 | `heavy_bio` / `shock` | Rock Slinger, Spiked Ram-Cart // Flint Spearman |
| `copper_axeman` | **Copper Axeman** | 3 | `shock_infantry` | `war_camp` | 50F / 20W / 10Wd / 20C | 1 | 135 | 17 | 1.35 | 0.9(0) | 3.7 | `heavy_bio` / `shock` | Archers, War-Carts // Alloy Phalanx |
| `legionary` | **Banner Legionary** | 5 | `shock_infantry` | `war_camp` | 60F / 25W / 10Wd / 25G / 25C | 1 | 195 | 24 | 1.3 | 0.9(0) | 3.7 | `heavy_bio` / `shock` | Bowmen, Rams // Phalanx, Lancer |
| `bastion_swordsman` | **Bastion Greatsword** | 6 | `shock_infantry` | `war_camp` | 70F / 30W / 10Wd / 35G / 30C | 1 | 250 | 32 | 1.3 | 1(0) | 3.7 | `heavy_bio` / `shock` | Crossbowmen, Siege // Halberdier, Lancer |
| `assault_grenadier` | **Shock Grenadier** | 8 | `shock_infantry` | `war_camp` | 70F / 45W / 15Wd / 40G / 40C | 1 | 290 | 48 | 1.7 | 5.5(0) | 3.8 | `heavy_bio` / `explosive_aoe` | Musketeers, Fortifications // Cuirassier, Snipers |
| `trench_stormtrooper` | **Trench Stormtrooper** | 10 | `shock_infantry` | `war_camp` | 75F / 55W / 15Wd / 50G / 55C | 1 | 360 | 62 | 1.4 | 6(0) | 4.1 | `heavy_bio` / `explosive_aoe` | Bolt-Action Infantry, MG Teams // Assault Tanks, Snipers |
| `exo_breacher` | **Exo-Breacher** | 13 | `shock_infantry` | `war_camp` | 95F / 80W / 30Wd / 85G / 110C | 1 | 540 | 92 | 1.2 | 6.5(0) | 4.6 | `heavy_bio` / `explosive_aoe` | Exo-Troopers, Structures // Combat Walkers, Railgun Tanks |
| `singularity_vanguard` | **Singularity Vanguard** | 16 | `shock_infantry` | `war_camp` | 120F / 110W / 45Wd / 40S / 140G / 180C | 2 | 920 | 155 | 1.1 | 7.5(0) | 5.1 | `heavy_bio` / `energy_singularity` | Light Constructs, Infantry // Hover-Dreadnought, Artillery |
| `rock_slinger` | **Rock Slinger** | 1 | `archer_gun_line` | `sling_grounds` | 30F / 30W / 15Wd / 10S | 1 | 65 | 9 | 1.5 | 5.5(0) | 3.6 | `light_bio` / `ranged_arrow` | Flint Spearman, Civilians // Clubman, Spiked Ram-Cart |
| `shortbowman` | **Shortbowman** | 2 | `archer_gun_line` | `sling_grounds` | 35F / 35W / 25Wd | 1 | 75 | 13 | 1.45 | 6.5(0) | 3.6 | `light_bio` / `ranged_arrow` | Flint Spearman // Clubman, Scout Rider |
| `composite_bow` | **Composite Bowman** | 4 | `archer_gun_line` | `sling_grounds` | 40F / 45W / 30Wd / 15G / 10C | 1 | 105 | 19 | 1.4 | 7.5(0) | 3.7 | `light_bio` / `ranged_arrow` | Alloy Phalanx, Revealed Veiled Blade // Legionary, Cataphract |
| `heavy_crossbow` | **Heavy Crossbowman** | 6 | `archer_gun_line` | `sling_grounds` | 45F / 50W / 35Wd / 25G / 25C | 1 | 130 | 34 | 2.1 | 8(0) | 3.5 | `light_bio` / `ranged_arrow` | Halberdier, Light Bio // Lancer, Catapult |
| `matchlock_gunner` | **Matchlock Arquebusier** | 7 | `archer_gun_line` | `war_camp` | 50F / 45W / 25Wd / 30G / 30C | 1 | 145 | 32 | 1.8 | 7.5(0) | 3.6 | `light_bio` / `ballistic` | Halberdier, Greatsword // Cuirassier, Bombard |
| `line_musketeer` | **Flintlock Musketeer** | 8 | `archer_gun_line` | `war_camp` | 55F / 50W / 25Wd / 35G / 35C | 1 | 175 | 40 | 1.65 | 8(0) | 3.7 | `light_bio` / `ballistic` | Halberdier, Dragoons // Cuirassier, Field Bombard |
| `breech_rifleman` | **Breech-Loader Rifleman** | 9 | `archer_gun_line` | `war_camp` | 60F / 55W / 25Wd / 40G / 45C | 1 | 210 | 48 | 1.45 | 8.5(0) | 3.8 | `light_bio` / `ballistic` | Musketeers, Cavalry // Gatling Team, Artillery |
| `trench_rifleman` | **Bolt-Action Infantry** | 10 | `archer_gun_line` | `war_camp` | 65F / 60W / 25Wd / 45G / 55C | 1 | 255 | 58 | 1.35 | 8.5(0) | 3.9 | `light_bio` / `ballistic` | AT/AA Squads // Assault Tank, Howitzer |
| `smg_trooper` | **Blitz SMG Trooper** | 11 | `archer_gun_line` | `war_camp` | 70F / 65W / 25Wd / 55G / 65C | 1 | 310 | 46 | 0.85 | 8(0) | 4.1 | `light_bio` / `ballistic` | Bazooka Squad, Infantry // Blitz AP Tank, Dive Bomber |
| `assault_marine` | **M16/AK Assault Marine** | 12 | `archer_gun_line` | `war_camp` | 80F / 75W / 30Wd / 65G / 80C | 1 | 380 | 58 | 0.8 | 9(0) | 4.2 | `light_bio` / `ballistic` | AT/AA Squads, Light Bio // Main Battle Tank, Attack Helicopter |
| `exo_trooper` | **Exo-Frame Trooper** | 13 | `archer_gun_line` | `war_camp` | 90F / 90W / 40Wd / 80G / 110C | 1 | 490 | 74 | 0.78 | 9.5(0) | 4.5 | `heavy_bio` / `ballistic` | Drones, AT Squads // Combat Walker, Railgun Tank |
| `pulse_vanguard` | **Neural Pulse Trooper** | 14 | `archer_gun_line` | `war_camp` | 105F / 110W / 45Wd / 100G / 145C | 1 | 620 | 96 | 0.8 | 10(0) | 4.7 | `heavy_bio` / `energy_singularity` | Swarm Drones, Light Machines // Railgun Tank, Plasma Mortar |
| `synth_construct` | **Lattice War-Construct** | 15 | `archer_gun_line` | `war_camp` | 115F / 135W / 55Wd / 40S / 125G / 190C | 1 | 790 | 125 | 0.82 | 10.5(0) | 4.9 | `light_machine` / `energy_singularity` | Infantry, Drones // Railgun Tank, Walkers |
| `singularity_avatar` | **Singularity Avatar** | 18 | `archer_gun_line` | `cyber_foundry` | 220F / 260W / 120Wd / 120S / 280G / 380C | 3 | 1950 | 260 | 1 | 12(0) | 5.4 | `heavy_armor` / `energy_singularity` | Constructs, Armor, Structures // Relativistic Siege, Anti-Armor focus |
| `spiked_ram_cart` | **Spiked Ram-Cart** | 1 | `siege_ram_assault` | `cartwright_pit` | 40F / 35Wd / 20S | 2 | 160 | 26 | 2 | 0.9(0) | 4.3 | `light_machine` / `shock` | Rock Slinger, Early Buildings // Clubman, Flint Spearman |
| `copper_war_cart` | **Copper-Axled War-Cart** | 3 | `siege_ram_assault` | `cartwright_pit` | 45F / 40Wd / 15S / 40C | 2 | 260 | 38 | 1.9 | 1(0) | 4.6 | `light_machine` / `siege` | Walls, Towers, Archers // Copper Axeman, Alloy Phalanx |
| `battering_ram` | **Ironclad Battering Ram** | 5 | `siege_ram_assault` | `cartwright_pit` | 55F / 70Wd / 30S / 80C | 2 | 540 | 65 | 2.2 | 1(0) | 3.1 | `heavy_armor` / `siege` | Walls, Gates, Buildings // Legionary, Cavalry |
| `siege_breacher_wagon` | **Powder Breacher Wagon** | 7 | `siege_ram_assault` | `cartwright_pit` | 60F / 40W / 85Wd / 30S / 45G / 110C | 3 | 680 | 95 | 2.4 | 5(0) | 3.4 | `heavy_armor` / `explosive_aoe` | Walls, Gun Lines // Cuirassier, Bombard |
| `landship_tank` | **Mk-I Assault Tank (HE)** | 10 | `siege_ram_assault` | `armor_foundry` | 65F / 90W / 40Wd / 80G / 170C | 3 | 660 | 82 | 2.3 | 8(0) | 3.7 | `heavy_armor` / `explosive_aoe` | Infantry, MG Teams, Howitzers // Blitz AP Tank, Bazooka Squad |
| `heavy_he_tank` | **Flame/HE Assault Tank** | 12 | `siege_ram_assault` | `armor_foundry` | 75F / 130W / 50Wd / 30S / 130G / 250C | 3 | 1120 | 140 | 2.1 | 9(0) | 4.4 | `heavy_armor` / `explosive_aoe` | Marines, Bunkers, Artillery // Main Battle Tank, Attack Helicopter |
| `siege_walker` | **Autonomous Siege Walker** | 14 | `siege_ram_assault` | `cyber_foundry` | 85F / 180W / 80Wd / 80S / 190G / 360C | 4 | 1850 | 220 | 2 | 10.5(0) | 4.2 | `heavy_armor` / `siege` | Fortifications, Bases, Clumped Infantry // Railgun Tank, Bombers |
| `stellar_siege_titan` | **Stellar Siege Titan** | 17 | `siege_ram_assault` | `cyber_foundry` | 120F / 280W / 140Wd / 180S / 320G / 520C | 5 | 3300 | 390 | 2.2 | 12.5(0) | 4.1 | `heavy_armor` / `siege` | Shield Anchors, Bases, Wonders // Swarm Titans, Orbital Gunships |
| `trail_scout` | **Trail Scout** | 1 | `scout_detector` | `sling_grounds` | 40F / 20W / 10Wd | 1 | 80 | 7 | 1.3 | 1(0) | 4.8 | `light_bio` / `shock` | Fog of War, Early Raiders // Clubman, Archers |
| `scout_hound` | **Scout Patrol & Hound** | 4 | `scout_detector` | `sling_grounds` | 50F / 25W / 10Wd / 15G | 1 | 115 | 11 | 1.2 | 1(0) | 5.1 | `light_bio` / `shock` | Veiled Blade, Hitmen // Archers, Cavalry |
| `obs_balloon` | **Observation Balloon** | 8 | `scout_detector` | `sling_grounds` | 40F / 40W / 70Wd / 45G / 35C | 1 | 180 | 0 | 1 | 0(0) | 4.4 | `air_unit` / `shock` | Snipers, Hitmen, Ambush // Musketeers, Fighters |
| `recon_jeep` | **Armored Recon Car** | 10 | `scout_detector` | `sling_grounds` | 40F / 60W / 30Wd / 50G / 80C | 1 | 280 | 24 | 1.1 | 7(0) | 6.2 | `light_machine` / `ballistic` | Venom/Contract Hitmen, Snipers // Tanks, AT Squads |
| `sensor_drone` | **Recon Sensor Drone** | 13 | `scout_detector` | `sling_grounds` | 50W / 40Wd / 65G / 110C | 1 | 240 | 0 | 1 | 0(0) | 6.6 | `air_unit` / `energy_singularity` | Saboteurs, Submarines // AA Battery, Fighters |
| `recon_satellite` | **Orbital Recon Satellite** | 16 | `scout_detector` | `sling_grounds` | 90W / 70Wd / 40S / 140G / 210C | 2 | 520 | 0 | 1 | 0(0) | 7.5 | `air_unit` / `energy_singularity` | Void Saboteur, Hidden Bases // Interceptors, Laser AA |
| `hearth_shaman` | **Hearth Shaman** | 1 | `mystic_priest` | `sanctuary` | 45F / 45W / 20Wd / 30G | 1 | 95 | 0 | 1.5 | 6(0) | 3.4 | `light_bio` / `shock` | Attrition, Expensive single units // Archers, Scout Riders, Assassins |
| `temple_oracle` | **Temple Oracle** | 4 | `mystic_priest` | `sanctuary` | 55F / 55W / 20Wd / 75G | 1 | 130 | 0 | 1.4 | 7.5(0) | 3.5 | `light_bio` / `shock` | Cataphracts, Heavy Siege // Archers, Veiled Blade, Snipers |
| `field_chaplain` | **Field Chaplain** | 7 | `mystic_priest` | `sanctuary` | 65F / 65W / 25Wd / 105G / 25C | 1 | 180 | 0 | 1.3 | 8(0) | 3.7 | `light_bio` / `shock` | Heavy Cavalry, Artillery crews // Sharpshooters, Hitmen |
| `psi_splicer` | **Neural Psi-Splicer** | 13 | `mystic_priest` | `sanctuary` | 85F / 95W / 40Wd / 180G / 140C | 2 | 360 | 0 | 1.2 | 9.5(0) | 4.3 | `light_bio` / `energy_singularity` | Combat Walkers, Railgun Tanks // Snipers, Saboteurs, Swarm Drones |
| `singularity_harmonizer` | **Singularity Harmonizer** | 16 | `mystic_priest` | `sanctuary` | 110F / 130W / 60Wd / 30S / 260G / 240C | 2 | 560 | 0 | 1.1 | 10.5(0) | 4.8 | `heavy_bio` / `energy_singularity` | Heavy Dreadnoughts, Attritional wars // Phase Snipers, Orbital Bombers |
| `storm_caller` | **Storm Caller** | 2 | `calamity_seer` | `sanctuary` | 60F / 60W / 30Wd / 90G | 2 | 130 | 0 | 1 | 11(0) | 3.3 | `light_bio` / `shock` | Fortified clusters, Turtled economies // Archers, Cavalry, Assassins, Grand Academy shield |
| `elder_prophet` | **Ashfall Seer** | 6 | `calamity_seer` | `sanctuary` | 80F / 80W / 40Wd / 160G / 40C | 2 | 200 | 0 | 1 | 12(0) | 3.5 | `light_bio` / `shock` | Massed infantry, Siege lines // Snipers, Lancers, Grand Academy shield |
| `weather_controller` | **Atmospheric Conduit** | 12 | `calamity_seer` | `sanctuary` | 90F / 140W / 60Wd / 260G / 220C | 3 | 380 | 0 | 1 | 13.5(0) | 4.1 | `light_machine` / `energy_singularity` | Shielded bases, Radar grids // Fighters, Snipers, Saboteurs |
| `singularity_harbinger` | **Singularity Harbinger** | 16 | `calamity_seer` | `sanctuary` | 120F / 200W / 90Wd / 60S / 380G / 360C | 3 | 640 | 0 | 1 | 15(0) | 4.6 | `heavy_armor` / `energy_singularity` | Clumped dreadnoughts, Wonder pushes // Void Interceptors, Phase Snipers |
| `flint_spearman` | **Flint Spearman** | 2 | `pierce_anti_armor_inf` | `war_camp` | 40F / 25W / 15Wd / 10S | 1 | 95 | 12 | 1.45 | 1.1(0) | 3.5 | `light_bio` / `pierce` | Clubman, Scout Rider // Rock Slinger, Shortbowman |
| `alloy_phalanx` | **Alloy Phalanx** | 4 | `pierce_anti_armor_inf` | `war_camp` | 50F / 30W / 15Wd / 25C | 1 | 160 | 19 | 1.4 | 1.2(0) | 3.4 | `light_bio` / `pierce` | Copper Axeman, Cataphract // Composite Bowman, Veiled Blade |
| `halberdier` | **Halberdier** | 7 | `pierce_anti_armor_inf` | `war_camp` | 65F / 40W / 20Wd / 20G / 35C | 1 | 230 | 29 | 1.35 | 1.3(0) | 3.6 | `light_bio` / `pierce` | Lancer, Cuirassier, Greatsword // Matchlock, Field Bombard |
| `at_rifleman` | **Anti-Tank Rifleman** | 10 | `pierce_anti_armor_inf` | `war_camp` | 65F / 55W / 20Wd / 40G / 70C | 1 | 220 | 68 | 2.4 | 8(0) | 3.8 | `light_bio` / `anti_armor` | Armored Cars, Mk-I Tanks // Bolt-Action Infantry, MG Teams |
| `bazooka_squad` | **Bazooka Rocket Squad** | 11 | `pierce_anti_armor_inf` | `war_camp` | 70F / 60W / 20Wd / 55G / 95C | 1 | 250 | 98 | 2.6 | 8.5(0) | 3.8 | `light_bio` / `anti_armor` | Blitz AP Tanks, Main Battle Tanks // Assault Marines, Snipers |
| `atgm_squad` | **Guided ATGM Squad** | 13 | `pierce_anti_armor_inf` | `war_camp` | 85F / 80W / 30Wd / 80G / 130C | 1 | 340 | 150 | 2.6 | 10(0) | 4.1 | `light_bio` / `anti_armor` | Railgun Tanks, Combat Walkers // Exo-Troopers, Snipers |
| `rail_lance_inf` | **Rail-Lance Infantry** | 16 | `pierce_anti_armor_inf` | `war_camp` | 100F / 110W / 40Wd / 30S / 130G / 190C | 2 | 520 | 240 | 2.4 | 11.5(0) | 4.6 | `heavy_bio` / `anti_armor` | Hover-Dreadnoughts, Siege Titans // Singularity Vanguards, Artillery |
| `fishing_raft` | **Fishing Raft** | 2 | `naval_eco` | `dockyard` | 30F / 20W / 55Wd | 1 | 130 | 0 | 1 | 0(0) | 3.8 | `naval_hull` / `shock` | Eco boom // All Warships |
| `fishing_boat` | **Fishing Boat** | 4 | `naval_eco` | `dockyard` | 40F / 30W / 75Wd / 15C | 1 | 200 | 0 | 1 | 0(0) | 4.3 | `naval_hull` / `shock` | Eco boom // All Warships |
| `steam_trawler` | **Steam Trawler** | 9 | `naval_eco` | `dockyard` | 50F / 60W / 90Wd / 30G / 60C | 1 | 360 | 0 | 1 | 0(0) | 4.9 | `naval_hull` / `shock` | Eco boom // Submarines, Warships |
| `auto_harvester_ship` | **Automated Bio-Trawler** | 14 | `naval_eco` | `dockyard` | 40F / 90W / 100Wd / 70G / 130C | 1 | 620 | 0 | 1 | 0(0) | 5.6 | `naval_hull` / `shock` | Eco boom // Drone Subs, Aircraft |
| `log_ferry` | **Log Ferry** | 2 | `naval_transport` | `dockyard` | 20F / 20W / 75Wd | 1 | 200 | 0 | 1 | 0(0) | 4 | `naval_hull` / `shock` | Amphibious raids // Warships |
| `troop_galley` | **Troop Galley** | 4 | `naval_transport` | `dockyard` | 40F / 30W / 100Wd / 20G / 20C | 2 | 380 | 0 | 1 | 0(0) | 4.6 | `naval_hull` / `shock` | Amphibious invasions // Warships |
| `steam_transport` | **Steam Troopship** | 9 | `naval_transport` | `dockyard` | 40F / 70W / 110Wd / 40G / 80C | 2 | 720 | 0 | 1 | 0(0) | 5.4 | `naval_hull` / `shock` | Naval landings // Submarines, Battleships |
| `hover_carrier` | **Amphibious Hover-Carrier** | 14 | `naval_transport` | `dockyard` | 40F / 120W / 120Wd / 40S / 100G / 180C | 3 | 1300 | 0 | 1 | 0(0) | 6.6 | `naval_hull` / `shock` | Rapid landings // Railgun Cruisers, Air |
| `scout_rider` | **Steppe Scout Rider** | 3 | `cavalry_to_ap_tank` | `corral_stables` | 65F / 15Wd / 45G | 2 | 165 | 18 | 1.4 | 1(0) | 5.4 | `cavalry` / `shock` | Shortbowmen, Civilians // Flint Spearman, Alloy Phalanx |
| `cataphract` | **Banner Cataphract** | 5 | `cavalry_to_ap_tank` | `corral_stables` | 80F / 15Wd / 70G / 25C | 2 | 270 | 28 | 1.4 | 1(0) | 5.2 | `cavalry` / `shock` | Archers, Siege // Alloy Phalanx, Halberdier |
| `bastion_knight` | **Bastion Lancer** | 6 | `cavalry_to_ap_tank` | `corral_stables` | 90F / 20Wd / 90G / 35C | 2 | 360 | 38 | 1.4 | 1.1(0) | 5.2 | `cavalry` / `pierce` | Greatswords, Crossbows, Trebuchets // Halberdier, Phalanx |
| `cuirassier` | **Imperial Cuirassier** | 8 | `cavalry_to_ap_tank` | `corral_stables` | 100F / 20Wd / 105G / 45C | 2 | 440 | 48 | 1.35 | 1(0) | 5.4 | `cavalry` / `shock` | Musketeers, Field Bombards // Halberdier, Dragoons |
| `armored_car` | **Armored Cavalry Car** | 10 | `cavalry_to_ap_tank` | `armor_foundry` | 40F / 75W / 25Wd / 75G / 140C | 2 | 520 | 68 | 1.8 | 8(0) | 5.8 | `light_machine` / `anti_armor` | Artillery, Infantry, Landships // AT Rifleman, Blitz AP Tank |
| `medium_ap_tank` | **Blitz AP Tank** | 11 | `cavalry_to_ap_tank` | `armor_foundry` | 65F / 110W / 30Wd / 105G / 210C | 3 | 820 | 115 | 2.5 | 9(0) | 4.4 | `heavy_armor` / `anti_armor` | Assault Tanks, Artillery // Bazooka Squad, Dive Bomber |
| `main_battle_tank` | **Main Battle Tank** | 12 | `cavalry_to_ap_tank` | `armor_foundry` | 75F / 140W / 40Wd / 40S / 140G / 270C | 3 | 1180 | 155 | 2.3 | 10(0) | 4.7 | `heavy_armor` / `anti_armor` | Tanks, Infantry, Artillery // Attack Helicopter, ATGM Squad |
| `railgun_tank` | **Neural Railgun Tank** | 14 | `cavalry_to_ap_tank` | `armor_foundry` | 190W / 60Wd / 100S / 190G / 370C | 3 | 1650 | 240 | 2.4 | 11.5(0) | 5 | `heavy_armor` / `anti_armor` | Combat Walkers, Heavy Armor // Swarm Titans, Orbital Gunships |
| `hover_dreadnought` | **Stellar Hover-Dreadnought** | 17 | `cavalry_to_ap_tank` | `armor_foundry` | 100F / 300W / 120Wd / 220S / 340G / 540C | 5 | 3400 | 420 | 2.5 | 13(0) | 4.8 | `heavy_armor` / `energy_singularity` | Armor Columns, Walkers, Bases // Orbital Gunships, Rail-Lance Inf |
| `river_galley` | **Copper-Prow Galley** | 3 | `naval_light_warship` | `dockyard` | 50F / 60W / 110Wd / 30G / 45C | 2 | 380 | 28 | 1.8 | 6.5(0) | 4.6 | `naval_hull` / `ranged_arrow` | Fishing Boats, Shoreline Infantry // Watchtowers, Quadrireme |
| `war_trireme` | **War Trireme** | 5 | `naval_light_warship` | `dockyard` | 60F / 70W / 130Wd / 50G / 60C | 2 | 580 | 42 | 1.8 | 7.5(0) | 4.9 | `naval_hull` / `ranged_arrow` | Transports, Galleys // Heavy Quadrireme |
| `frigate` | **Naval Frigate** | 8 | `naval_light_warship` | `dockyard` | 65F / 90W / 160Wd / 75G / 90C | 3 | 940 | 72 | 2 | 9.5(0) | 5.2 | `naval_hull` / `ballistic` | Galleons, Transports // Ironclads, Coastal Forts |
| `gunboat_destroyer` | **Torpedo Destroyer** | 10 | `naval_light_warship` | `dockyard` | 55F / 130W / 110Wd / 110G / 180C | 3 | 1350 | 115 | 2 | 11(0) | 5.6 | `naval_hull` / `anti_armor` | Submarines, Transports // Battleships, Dive Bombers |
| `missile_destroyer` | **Aegis Destroyer** | 12 | `naval_light_warship` | `dockyard` | 60F / 190W / 100Wd / 60S / 180G / 300C | 4 | 2100 | 185 | 2.1 | 13.5(0) | 5.8 | `naval_hull` / `anti_air` | Submarines, Aircraft // Railgun Cruisers, Bombers |
| `orbital_corvette` | **Orbital-Link Corvette** | 16 | `naval_light_warship` | `dockyard` | 60F / 260W / 130Wd / 100S / 260G / 420C | 4 | 3100 | 290 | 1.9 | 15(0) | 6.4 | `naval_hull` / `anti_air` | Drone Subs, Orbital Gunships // Plasma Sea-Fortress |
| `horse_archer` | **Mounted Archer** | 4 | `ranged_cav_to_skimmer` | `corral_stables` | 60W / 25Wd / 55G | 2 | 155 | 20 | 1.45 | 6.5(0) | 5.3 | `cavalry` / `ranged_arrow` | Alloy Phalanx, Slow Infantry // Composite Bowman, Cataphract |
| `dragoon` | **Flintlock Dragoon** | 8 | `ranged_cav_to_skimmer` | `corral_stables` | 80W / 25Wd / 90G / 40C | 2 | 310 | 44 | 1.65 | 6.5(0) | 5.5 | `cavalry` / `ballistic` | Cuirassier, Raiders // Musketeers, Halberdier |
| `recon_gun_truck` | **Fast Assault Halftrack** | 10 | `ranged_cav_to_skimmer` | `corral_stables` | 30F / 90W / 30Wd / 85G / 120C | 2 | 460 | 64 | 1.3 | 8(0) | 6.1 | `light_machine` / `ballistic` | Infantry, Artillery // AP Tanks, Bazooka Squad |
| `fast_hover_skimmer` | **Neural Hover-Skimmer** | 14 | `ranged_cav_to_skimmer` | `corral_stables` | 130W / 50Wd / 40S / 140G / 200C | 2 | 680 | 110 | 1.15 | 8.5(0) | 6.9 | `light_machine` / `energy_singularity` | Artillery, Constructs // Railgun Tanks, Fighters |
| `grav_skimmer` | **Orbital Grav-Skimmer** | 16 | `ranged_cav_to_skimmer` | `corral_stables` | 160W / 70Wd / 60S / 180G / 240C | 2 | 880 | 155 | 1.1 | 9.5(0) | 7.4 | `light_machine` / `energy_singularity` | Artillery, Harassment // Hover-Dreadnought, Air |
| `torsion_catapult` | **Torsion Catapult** | 4 | `ranged_artillery` | `cartwright_pit` | 40F / 90Wd / 60S / 30G / 50C | 2 | 210 | 60 | 4 | 11(0) | 2.7 | `light_machine` / `siege` | Towers, Walls, Clumped Infantry // Cavalry, Infantry |
| `trebuchet` | **Counterweight Trebuchet** | 6 | `ranged_artillery` | `cartwright_pit` | 50F / 120Wd / 90S / 50G / 80C | 3 | 320 | 115 | 5 | 13.5(0) | 2.4 | `light_machine` / `siege` | Forts, Walls, Buildings // Lancers, Greatswords |
| `field_cannon` | **Field Bombard** | 7 | `ranged_artillery` | `cartwright_pit` | 45F / 40W / 80Wd / 30S / 70G / 130C | 3 | 360 | 135 | 4.2 | 13(0) | 2.8 | `light_machine` / `explosive_aoe` | Musketeers, Halberdiers, Forts // Cuirassier, Dragoon |
| `heavy_howitzer` | **Heavy Howitzer** | 10 | `ranged_artillery` | `cartwright_pit` | 55F / 80W / 60Wd / 100G / 200C | 3 | 460 | 210 | 4.5 | 15.5(0) | 2.9 | `light_machine` / `explosive_aoe` | Entrenched Infantry, Bunkers // Tanks, Bombers |
| `rocket_artillery` | **MLRS Rocket Battery** | 12 | `ranged_artillery` | `cartwright_pit` | 55F / 110W / 70Wd / 140G / 260C | 3 | 560 | 275 | 4.6 | 16.5(0) | 3.4 | `light_machine` / `explosive_aoe` | Massed Infantry, Light Armor // Attack Helicopters, Tanks |
| `plasma_artillery` | **Lattice Plasma Mortar** | 15 | `ranged_artillery` | `cartwright_pit` | 160W / 90Wd / 80S / 180G / 340C | 3 | 780 | 380 | 4.2 | 17.5(0) | 3.5 | `light_machine` / `explosive_aoe` | Shield Anchors, Massed Constructs // Grav-Skimmers, Orbital Gunships |
| `relativistic_cannon` | **Relativistic Siege Cannon** | 17 | `ranged_artillery` | `cartwright_pit` | 220W / 120Wd / 140S / 280G / 460C | 4 | 1150 | 560 | 4.5 | 19(0) | 3.6 | `heavy_armor` / `siege` | Wonders, Shield Anchors, Dreadnoughts // Void Interceptors, Grav-Skimmers |
| `heavy_quadrireme` | **Heavy Quadrireme** | 5 | `naval_capital` | `dockyard` | 70F / 80W / 170Wd / 20S / 70G / 80C | 3 | 760 | 62 | 2.5 | 8.5(0) | 4.3 | `naval_hull` / `siege` | Docks, Light Ships // Triremes (mass), Coastal Artillery |
| `war_galleon` | **Broadside Galleon** | 7 | `naval_capital` | `dockyard` | 75F / 100W / 200Wd / 20S / 90G / 120C | 3 | 1080 | 100 | 3 | 10.5(0) | 4.6 | `naval_hull` / `siege` | Docks, Frigates, Coastal Towers // Submarines, Coastal Cannons |
| `ironclad` | **Steam Ironclad** | 9 | `naval_capital` | `dockyard` | 60F / 140W / 140Wd / 60S / 120G / 220C | 3 | 1680 | 150 | 3 | 11.5(0) | 4.9 | `naval_hull` / `anti_armor` | Galleons, Coastal Forts // Submarines, Bombers |
| `dreadnought_bb` | **Dreadnought Battleship** | 11 | `naval_capital` | `dockyard` | 80F / 210W / 130Wd / 80S / 210G / 340C | 4 | 2800 | 260 | 3.4 | 14.5(0) | 4.8 | `naval_hull` / `siege` | Destroyers, Coastal Bases // Submarines, Dive Bombers, Carriers |
| `railgun_cruiser` | **Neural Railgun Cruiser** | 14 | `naval_capital` | `dockyard` | 60F / 260W / 150Wd / 120S / 290G / 460C | 5 | 3800 | 390 | 3.2 | 16.5(0) | 5.4 | `naval_hull` / `anti_armor` | Carriers, Coastal Defenses // Drone Subs, Orbital Bombers |
| `plasma_sea_fortress` | **Plasma Sea-Fortress** | 17 | `naval_capital` | `dockyard` | 80F / 340W / 190Wd / 180S / 390G / 620C | 6 | 5400 | 560 | 3.2 | 18(0) | 5.2 | `naval_hull` / `energy_singularity` | Fleets, Coastal Wonders // Void Interceptors, Drone Subs |
| `sharpshooter` | **Stealth Sharpshooter** | 8 | `stealth_sniper` | `sling_grounds` | 60F / 50W / 25Wd / 75G / 45C | 1 | 120 | 165 | 4.2 | 12(0) | 3.4 | `stealth_bio` / `ballistic` | Musketeers, Medics, Priests // Detectors, Cavalry, Artillery |
| `modern_sniper` | **Tactical Sniper** | 11 | `stealth_sniper` | `sling_grounds` | 75F / 65W / 25Wd / 105G / 75C | 1 | 165 | 280 | 4 | 13.5(0) | 3.6 | `stealth_bio` / `ballistic` | Infantry, Bazooka/SAM, Medics // Radar/Sensor Drones, Tanks |
| `rail_sniper` | **Neural Rail-Sniper** | 14 | `stealth_sniper` | `sling_grounds` | 90F / 90W / 35Wd / 150G / 130C | 2 | 250 | 440 | 3.9 | 15(0) | 4 | `stealth_bio` / `energy_singularity` | Exo-Troopers, Psi-Splicers // Sensor Drones, Walkers |
| `phase_sniper` | **Phase Sniper** | 17 | `stealth_sniper` | `sling_grounds` | 110F / 120W / 50Wd / 20S / 220G / 190C | 2 | 380 | 680 | 3.8 | 16.5(0) | 4.4 | `stealth_bio` / `energy_singularity` | Vanguards, Harmonizers, Heroes // Recon Satellites, Orbital Bombers |
| `field_medic` | **Field Medic** | 8 | `field_medic` | `war_camp` | 55F / 65W / 15Wd / 45G / 20C | 1 | 140 | 0 | 1 | 4.5(0) | 3.8 | `light_bio` / `shock` | Sustained combat // Sharpshooters, Hitmen, Artillery |
| `trauma_team` | **Combat Trauma Team** | 11 | `field_medic` | `war_camp` | 70F / 80W / 20Wd / 65G / 45C | 1 | 220 | 0 | 1 | 5.5(0) | 4.2 | `light_bio` / `shock` | Venom Hitman Poison, Attrition // Snipers, Tanks |
| `nano_medic` | **Nano-Medic Drone** | 14 | `field_medic` | `war_camp` | 40F / 100W / 40Wd / 100G / 120C | 1 | 360 | 0 | 1 | 6.5(0) | 5 | `light_machine` / `energy_singularity` | Attrition, Walkers // AA, Railguns |
| `bio_restorer` | **Bio-Restoration Unit** | 17 | `field_medic` | `war_camp` | 60F / 140W / 60Wd / 30S / 150G / 180C | 2 | 580 | 0 | 1 | 7.5(0) | 5.4 | `light_machine` / `energy_singularity` | Attrition // Orbital Strikes, Focus fire |
| `gatling_team` | **Gatling Team** | 9 | `anti_infantry_suppression` | `war_camp` | 70F / 55W / 25Wd / 50G / 85C | 2 | 230 | 28 | 0.35 | 8.5(0) | 3 | `light_bio` / `ballistic` | All Infantry, Revealed Hitmen // Tanks, Artillery, Snipers |
| `heavy_mg` | **Heavy Machine Gunner** | 10 | `anti_infantry_suppression` | `war_camp` | 75F / 65W / 25Wd / 65G / 105C | 2 | 290 | 36 | 0.32 | 9(0) | 3.2 | `light_bio` / `ballistic` | Infantry, Revealed Hitmen // Tanks, Howitzers |
| `autocannon_squad` | **Autocannon Squad** | 12 | `anti_infantry_suppression` | `war_camp` | 85F / 80W / 30Wd / 85G / 140C | 2 | 410 | 52 | 0.35 | 9.5(0) | 3.6 | `light_bio` / `ballistic` | Marines, AT/AA Squads // Main Battle Tanks, Helicopters |
| `plasma_suppressor` | **Plasma Suppressor Pod** | 15 | `anti_infantry_suppression` | `war_camp` | 80F / 120W / 50Wd / 30S / 130G / 220C | 2 | 680 | 88 | 0.38 | 10.5(0) | 4.2 | `light_machine` / `energy_singularity` | Constructs, Exo-Troopers, Swarms // Railgun Tanks, Artillery |
| `mobile_flak` | **Mobile Flak Halftrack** | 10 | `mobile_aa` | `armor_foundry` | 45F / 80W / 30Wd / 70G / 140C | 2 | 480 | 68 | 1.1 | 11.5(0) | 4.6 | `light_machine` / `anti_air` | Fighters, Bombers // AP Tanks, Bazooka Squad |
| `mobile_sam` | **Mobile SAM Carrier** | 12 | `mobile_aa` | `armor_foundry` | 45F / 110W / 40Wd / 105G / 210C | 2 | 680 | 115 | 1.2 | 13(0) | 4.9 | `light_machine` / `anti_air` | Supersonic Jets, Helicopters // Main Battle Tanks, Artillery |
| `laser_aa_walker` | **Laser AA Walker** | 14 | `mobile_aa` | `armor_foundry` | 40F / 150W / 60Wd / 40S / 150G / 290C | 3 | 1050 | 175 | 1 | 14.5(0) | 4.8 | `heavy_armor` / `anti_air` | Stealth Bombers, Gunships, Drones // Railgun Tanks, Siege Walkers |
| `orbital_pd_skimmer` | **Orbital Point-Defense Skimmer** | 17 | `mobile_aa` | `armor_foundry` | 40F / 210W / 80Wd / 80S / 220G / 400C | 3 | 1600 | 270 | 0.9 | 16(0) | 5.8 | `heavy_armor` / `anti_air` | Void Interceptors, Orbital Bombers // Hover-Dreadnoughts |
| `biplane_fighter` | **Biplane Fighter** | 10 | `air_fighter` | `airfield` | 40F / 85W / 55Wd / 90G / 140C | 2 | 340 | 62 | 0.9 | 7(0) | 8.5 | `air_unit` / `anti_air` | Bombers, Balloons // AA Battery, Mobile Flak |
| `prop_interceptor` | **Blitz Prop Interceptor** | 11 | `air_fighter` | `airfield` | 40F / 110W / 45Wd / 120G / 190C | 2 | 460 | 88 | 0.85 | 8(0) | 9.6 | `air_unit` / `anti_air` | Dive Bombers, Fighters // Flak, SAM |
| `supersonic_jet` | **Supersonic Jet** | 12 | `air_fighter` | `airfield` | 40F / 140W / 50Wd / 150G / 240C | 2 | 600 | 120 | 0.85 | 9(0) | 11 | `air_unit` / `anti_air` | Bombers, Helicopters // SAM Site, Stinger Squad |
| `stealth_fighter` | **Stealth Air-Superiority Fighter** | 14 | `air_fighter` | `airfield` | 40F / 190W / 70Wd / 220G / 330C | 3 | 920 | 185 | 0.8 | 10.5(0) | 12.2 | `air_unit` / `anti_air` | Stealth Bombers, Gunships // Laser AA, Radar + Fighters |
| `void_interceptor` | **Void Interceptor** | 17 | `air_fighter` | `airfield` | 40F / 260W / 100Wd / 40S / 320G / 460C | 3 | 1450 | 290 | 0.75 | 12(0) | 13.5 | `air_unit` / `anti_air` | Orbital Bombers, Satellites, Gunships // Orbital PD Skimmer, Laser AA |
| `biplane_bomber` | **Biplane Bomber** | 10 | `air_bomber` | `airfield` | 45F / 100W / 70Wd / 100G / 170C | 3 | 420 | 175 | 6 | 2(0) | 6.8 | `air_unit` / `siege` | Artillery, Buildings, Tanks // Biplane Fighters, AA Battery |
| `dive_bomber` | **Blitz Dive Bomber** | 11 | `air_bomber` | `airfield` | 50F / 120W / 60Wd / 120G / 210C | 3 | 540 | 260 | 6 | 2(0) | 7.5 | `air_unit` / `siege` | Tanks, Battleships, Buildings // Prop Interceptors, Mobile Flak |
| `stealth_bomber` | **Strategic Stealth Bomber** | 13 | `air_bomber` | `airfield` | 50F / 190W / 90Wd / 220G / 340C | 4 | 980 | 460 | 6 | 3(0) | 8.6 | `air_unit` / `siege` | Power Plants, Bases, Armor // Radar + Stealth Fighters, SAM |
| `orbital_bomber` | **Orbital Plasma Bomber** | 16 | `air_bomber` | `airfield` | 60F / 280W / 130Wd / 60S / 340G / 500C | 4 | 1650 | 780 | 6 | 4(0) | 9.6 | `air_unit` / `siege` | Wonders, Shield Anchors, Fleets // Void Interceptors, Orbital PD |
| `attack_sub` | **Diesel Attack Sub** | 10 | `naval_submarine` | `dockyard` | 45F / 130W / 50Wd / 120G / 200C | 3 | 740 | 185 | 3.4 | 9(0) | 5 | `naval_hull` / `anti_armor` | Ironclads, Battleships, Carriers // Torpedo Destroyer, Sensor Drones |
| `nuclear_sub` | **Nuclear Attack Sub** | 12 | `naval_submarine` | `dockyard` | 50F / 190W / 60Wd / 190G / 310C | 3 | 1250 | 290 | 3.2 | 11(0) | 5.6 | `naval_hull` / `anti_armor` | Battleships, Carriers // Aegis Destroyer, Sensor Drones |
| `drone_sub` | **Stealth Drone Sub** | 15 | `naval_submarine` | `dockyard` | 40F / 260W / 90Wd / 40S / 280G / 440C | 4 | 1950 | 440 | 3 | 13(0) | 6.3 | `naval_hull` / `anti_armor` | Railgun Cruisers, Plasma Sea-Fortress // Orbital-Link Corvette, Satellites |
| `fleet_carrier` | **Fleet Aircraft Carrier** | 11 | `naval_carrier` | `dockyard` | 90F / 220W / 160Wd / 60S / 240G / 380C | 5 | 2400 | 120 | 3 | 16(0) | 4.6 | `naval_hull` / `explosive_aoe` | Battleships, Coastal Bases // Submarines, Fighters |
| `supercarrier` | **Nuclear Supercarrier** | 13 | `naval_carrier` | `dockyard` | 100F / 290W / 180Wd / 80S / 320G / 500C | 5 | 3500 | 210 | 2.8 | 18(0) | 5 | `naval_hull` / `explosive_aoe` | Fleets, Coastal Industry // Nuclear Subs, Stealth Bombers |
| `drone_carrier` | **Drone-Swarm Carrier** | 16 | `naval_carrier` | `dockyard` | 100F / 360W / 220Wd / 120S / 420G / 640C | 6 | 4900 | 340 | 2.6 | 20(0) | 5.5 | `naval_hull` / `energy_singularity` | Fleets, Coastal Wonders // Drone Subs, Void Interceptors |
| `manpads_squad` | **Stinger AA Squad** | 12 | `anti_air_infantry` | `war_camp` | 70F / 65W / 20Wd / 65G / 100C | 1 | 240 | 85 | 2.2 | 11(0) | 3.9 | `light_bio` / `anti_air` | Fighters, Bombers, Helicopters // Infantry, Tanks, Artillery |
| `de_aa_squad` | **Directed-Energy AA Squad** | 15 | `anti_air_infantry` | `war_camp` | 85F / 95W / 35Wd / 110G / 170C | 1 | 420 | 155 | 1.9 | 13(0) | 4.4 | `heavy_bio` / `anti_air` | Orbital Gunships, Stealth Bombers, Drones // Walkers, Artillery |
| `attack_heli` | **Attack Helicopter** | 12 | `air_gunship` | `airfield` | 50F / 130W / 50Wd / 145G / 230C | 3 | 640 | 105 | 1.4 | 9(0) | 6.8 | `air_unit` / `anti_armor` | Main Battle Tanks, Artillery // Supersonic Jets, SAM Site, Stinger AA |
| `stealth_gunship` | **Tilt-Rotor Stealth Gunship** | 14 | `air_gunship` | `airfield` | 50F / 190W / 70Wd / 40S / 210G / 320C | 3 | 1050 | 175 | 1.4 | 10.5(0) | 7.6 | `air_unit` / `anti_armor` | Railgun Tanks, Walkers // Stealth Fighters, Laser AA |
| `orbital_gunship` | **Orbital Drop-Gunship** | 16 | `air_gunship` | `airfield` | 60F / 260W / 100Wd / 80S / 280G / 420C | 4 | 1700 | 285 | 1.4 | 12(0) | 8.6 | `air_unit` / `energy_singularity` | Hover-Dreadnoughts, Shield Anchors // Void Interceptors, Orbital PD |
| `combat_walker` | **Autonomous Assault Walker** | 14 | `heavy_mech_walker` | `cyber_foundry` | 85F / 180W / 80Wd / 80S / 210G / 390C | 4 | 1950 | 215 | 1.6 | 10.5(0) | 4.4 | `heavy_armor` / `explosive_aoe` | Exo-Troopers, Light Machines // Railgun Tanks, Stealth Gunships |
| `swarm_titan` | **Lattice Swarm Titan** | 15 | `heavy_mech_walker` | `cyber_foundry` | 95F / 220W / 100Wd / 100S / 260G / 460C | 4 | 2550 | 290 | 1.4 | 11.5(0) | 4.6 | `heavy_armor` / `anti_armor` | Railgun Tanks, Hover-Dreadnoughts // Plasma Suppressors, Orbital Bombers |
| `singularity_colossus` | **Singularity Colossus** | 18 | `heavy_mech_walker` | `cyber_foundry` | 160F / 340W / 180Wd / 220S / 440G / 680C | 6 | 4800 | 520 | 1.8 | 13.5(0) | 4.7 | `heavy_armor` / `energy_singularity` | Dreadnoughts, Bases, Constructs // Singularity Saboteur detonators, Relativistic Siege |
| `hero_a1` | **Korr the Flint-Breaker** | 1 | `hero_warrior` | `home_base` | 220F / 80W / 100Wd / 60S | 3 | 460 | 32 | 1.4 | 1(0) | 4.3 | `heavy_bio` / `shock` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a2` | **Tala the Spear-Runner** | 2 | `hero_warrior` | `home_base` | 240F / 100W / 110Wd / 50S / 60G | 3 | 560 | 40 | 1.35 | 1.3(0) | 4.6 | `heavy_bio` / `pierce` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a3` | **Bram Copper-Hand** | 3 | `hero_warrior` | `home_base` | 260F / 100W / 100Wd / 40S / 160G / 120C | 3 | 700 | 48 | 1.35 | 1.1(0) | 4.7 | `heavy_bio` / `shock` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a4` | **Thalassa the Phalanx-Cleaver** | 4 | `hero_warrior` | `home_base` | 280F / 110W / 90Wd / 260G / 150C | 3 | 880 | 58 | 1.35 | 1.2(0) | 4.8 | `heavy_bio` / `shock` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a5` | **General Drusus of the Banner** | 5 | `hero_warrior` | `home_base` | 300F / 120W / 80Wd / 340G / 170C | 3 | 1120 | 68 | 1.35 | 1.2(0) | 5.2 | `cavalry` / `shock` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a6` | **Sir Aldric the Bastion-Breaker** | 6 | `hero_warrior` | `home_base` | 320F / 130W / 80Wd / 420G / 190C | 4 | 1420 | 82 | 1.35 | 1.2(0) | 5.2 | `cavalry` / `pierce` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a7` | **Captain Vane of the Broadside** | 7 | `hero_warrior` | `home_base` | 320F / 150W / 90Wd / 480G / 220C | 4 | 1650 | 96 | 1.4 | 6.5(0) | 4.7 | `heavy_bio` / `ballistic` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a8` | **Duchess Mireille the Duelist** | 8 | `hero_warrior` | `home_base` | 330F / 160W / 80Wd / 540G / 250C | 4 | 1920 | 115 | 1.25 | 7.5(0) | 5.3 | `cavalry` / `ballistic` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a9` | **Marshal Kessel 'Iron Steam'** | 9 | `hero_warrior` | `home_base` | 340F / 180W / 90Wd / 600G / 300C | 4 | 2280 | 138 | 1.3 | 8(0) | 4.9 | `heavy_armor` / `explosive_aoe` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a10` | **Major Orlov the Trench-Wolf** | 10 | `hero_warrior` | `home_base` | 350F / 200W / 90Wd / 660G / 340C | 4 | 2650 | 162 | 1.2 | 8.5(0) | 4.9 | `heavy_bio` / `explosive_aoe` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a11` | **Colonel Vance 'Iron Wedge'** | 11 | `hero_warrior` | `home_base` | 360F / 230W / 100Wd / 60S / 740G / 400C | 5 | 3250 | 205 | 1.6 | 9.5(0) | 5.1 | `heavy_armor` / `anti_armor` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a12` | **Commander Reyes 'Shockwave'** | 12 | `hero_warrior` | `home_base` | 360F / 260W / 110Wd / 60S / 820G / 460C | 5 | 3850 | 245 | 1.4 | 10.5(0) | 5.6 | `heavy_armor` / `anti_armor` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a13` | **Director Kaelen-X** | 13 | `hero_warrior` | `home_base` | 380F / 290W / 120Wd / 80S / 920G / 540C | 5 | 4450 | 295 | 1.2 | 11(0) | 5.6 | `heavy_bio` / `energy_singularity` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a14` | **Valkyrie-09** | 14 | `hero_warrior` | `home_base` | 380F / 320W / 130Wd / 100S / 1020G / 620C | 5 | 5100 | 345 | 1.35 | 11.5(0) | 5.4 | `heavy_armor` / `energy_singularity` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a15` | **Nexus-Zero 'Swarm-Bane'** | 15 | `hero_warrior` | `home_base` | 400F / 350W / 150Wd / 120S / 1140G / 700C | 5 | 5800 | 405 | 1.2 | 12(0) | 5.6 | `heavy_armor` / `explosive_aoe` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a16` | **Admiral Solis of the Tether** | 16 | `hero_warrior` | `home_base` | 420F / 390W / 170Wd / 140S / 1280G / 800C | 6 | 6600 | 470 | 1.3 | 12.5(0) | 6.2 | `heavy_armor` / `energy_singularity` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a17` | **Seraph-VII 'Star-Lance'** | 17 | `hero_warrior` | `home_base` | 440F / 430W / 190Wd / 160S / 1440G / 900C | 6 | 7500 | 545 | 1.3 | 13(0) | 6.4 | `heavy_armor` / `energy_singularity` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |
| `hero_a18` | **Aethel, the Singularity Blade** | 18 | `hero_warrior` | `home_base` | 480F / 480W / 220Wd / 200S / 1650G / 1050C | 6 | 8800 | 660 | 1.15 | 13.5(0) | 6.8 | `heavy_armor` / `energy_singularity` | Frontline formations, Key enemy targets // Focus fire, Snipers, Anti-Armor / Massed counter-class |

---

## 8. Deterministic 10×10 Armor × Damage Counter Matrix

All values match `/data/armor_damage_matrix.json` exactly.

| Damage \ Armor | `light_bio` | `heavy_bio` | `cavalry` | `light_machine` | `heavy_armor` | `air_unit` | `naval_hull` | `structure` | `fortification` | `stealth_bio` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `shock` | 1.45x | 0.85x | 0.75x | 1.15x | 0.40x | 0.00x | 0.50x | 0.85x | 0.35x | 1.50x |
| `pierce` | 0.80x | 1.40x | 1.75x | 0.90x | 0.50x | 0.00x | 0.45x | 0.50x | 0.25x | 1.00x |
| `ranged_arrow` | 1.35x | 0.70x | 0.90x | 0.60x | 0.20x | 0.60x | 0.35x | 0.30x | 0.15x | 1.35x |
| `ballistic` | 1.30x | 1.15x | 1.00x | 0.95x | 0.35x | 0.50x | 0.55x | 0.45x | 0.20x | 1.40x |
| `explosive_aoe` | 1.50x | 1.30x | 1.10x | 1.25x | 0.85x | 0.00x | 0.90x | 1.30x | 0.95x | 1.60x |
| `anti_armor` | 0.45x | 0.65x | 1.10x | 1.50x | 1.85x | 0.00x | 1.40x | 1.15x | 0.85x | 0.45x |
| `anti_air` | 0.40x | 0.35x | 0.35x | 0.60x | 0.25x | 2.25x | 0.30x | 0.20x | 0.10x | 0.50x |
| `siege` | 0.65x | 0.75x | 0.55x | 1.10x | 0.95x | 0.00x | 1.35x | 2.20x | 2.00x | 0.65x |
| `assassin_blade` | 2.50x | 2.10x | 1.35x | 0.15x | 0.15x | 0.00x | 0.10x | 0.10x | 0.05x | 2.50x |
| `energy_singularity` | 1.25x | 1.25x | 1.20x | 1.30x | 1.25x | 1.15x | 1.25x | 1.20x | 1.10x | 1.25x |

---

## 9. Mercenary Guild & Redesigned Assassin → Hitman Branch → Saboteur Evolution (No Hard Cap)

All values match `/data/mercenaries.json` exactly. **Zero hard unit cap** — balanced by Gold cost, **2 Pop**, slow cooldowns, fragility, and affordable detection (*Watchtowers*, *Scout Patrols*, *Keen Watch* +3t detection).
- **10-Archer Acceptance Scenario (Tuned & Verified)**: A **Veiled Blade** (`60 HP`, `220 ATK`, `4.6s CD`) dropped into 10 **Composite Bowmen** (`105 HP`, `19 ATK × 1.35 = 25.65 dmg/arrow`, `0 min range`) kills **1** archer (**2** with *Twin Strike*), reveals immediately, and the remaining 8–9 archers turn and fire 1 volley (`205–231 dmg vs 60 HP`), killing it in **< 0.6 seconds**.
- **Era Evolution & Carried-Over War Crucible Upgrades** (*Swift Footwork* +15% base speed, *Shadow Stride* +20% cloaked speed, *Twin Strike*):
  - **Ages 4–6**: **Veiled Blade** (invisible melee knife assassin, 3.9 t/s, 1.50x rear backstab, +35% 2.5s passive escape, 5.0s OOC re-stealth).
  - **Ages 7–12 — Hitman Branch Choice at Mercenary Guild**:
    - *Branch A (Melee Poisoner)*: **Apothecary Hitman** (Age 7) → **Venom Hitman** (Age 10) — applies lethal Poison DoT over 4.0s and **stays invisible for 2.5s after first application** to tag 2–3 targets before revealing! *Twin Strike* carries over as **Contagion Spread** (+1 adjacent bio within 1.8t).
    - *Branch B (Ranged Marksman)*: **Silenced Hitman** (Age 7) → **Contract Marksman** (Age 10) — silenced 8.5–9.5t ranged kill-shot from stealth, immediately revealed on shot. *Twin Strike* carries over as **Piercing Round** (+1 bio behind target within 2.0t).
  - **Ages 13–18 — Saboteur Evolution**: **Bio-Nanite / Phantom Saboteur** (Age 13) → **Singularity / Void Saboteur** (Age 16) — retains stealth anti-bio attack AND plants **Heavy/Antimatter Detonators** on vehicles, tanks, mechs, robots, and buildings (slow `3.5s` plant breaks stealth, `28s` CD, `1400 / 2400` blast after `3.0s` fuse). *Twin Strike* carries over as **Dual-Charge / Contagion / Piercing**.
- **Separate Regular-Tree Sniper Line**: *Stealth Sharpshooter* (Age 8) → *Tactical Sniper* (11) → *Neural Rail-Sniper* (14) → *Phase Sniper* (17) at `Sling Grounds`, matching Empire Earth's structural slot.

| ID | Name | Line | Ages | Cost (F/W/Wd/S/G/C) | Pop | HP | ATK | CD | Rng | Spd | Mechanics & Carryover | Counters / Countered By |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| `merc_veiled_blade` | **Veiled Blade** | `merc_assassin_melee` | 4–6 | 45W / 140G | 2 | 60 | 220 | 4.6 | 0.9 | 3.9 | Invisible knife assassin (45% translucent to owner) until attacking; no ability button. Rear 120-deg backstab 1.50x. Re-stealths after 5.0s OOC. Dropped into 10 Composite Bowmen: kills 1 (2 w/ Twin Strike), reveals, and dies to 1 archer volley (<0.6s). Swift Footwork (+15% base speed), Shadow Stride (+20% cloaked speed), Twin Strike (+1 adjacent bio kill within 1.6t). | Isolated Composite Bowmen, Alloy Phalanx, Temple Oracles, Civilians // Group of Archers (0 min range), Watchtower (9-12t), Scout Patrol (10-13t), Cavalry |
| `merc_apothecary_hitman` | **Apothecary Hitman (Poisoner)** | `merc_assassin_melee` | 7–9 | 65W / 185G / 25C | 2 | 95 | 260 | 1.3 | 1 | 4 | Hitman Branch A (Melee Poisoner): applies lethal Poison DoT (260 bio dmg over 4.0s, stacks up to 2x). STAYS INVISIBLE for 2.5s after the first poison application so it can tag 2-3 targets before revealing! Re-stealths after 5.0s OOC. Swift Footwork (+15% base speed), Shadow Stride (+20% cloaked speed), Twin Strike -> Contagion Spread (each poison spreads to 1 adjacent bio unit within 1.8t). | Clumped Musketeers, Halberdiers, Artillery crews // Field Medics, Watchtowers/Balloons, Gatling Teams, Cuirassiers |
| `merc_venom_hitman` | **Venom Hitman (Poisoner)** | `merc_assassin_melee` | 10–12 | 85W / 245G / 55C | 2 | 140 | 460 | 1.25 | 1 | 4.1 | Modern Melee Poisoner: 460 bio DoT over 4.0s (stacks 2x); stays invisible 2.5s after first tag; 5.0s OOC re-stealth. Swift Footwork, Shadow Stride, Twin Strike -> Contagion Spread (+1 adjacent bio within 1.8t). | Assault Marines, Bazooka/Stinger Squads, Entrenched Infantry // Combat Trauma Teams, Radar Array (18t), Armored Recon, Tanks |
| `merc_bionanite_saboteur` | **Bio-Nanite Saboteur** | `merc_assassin_melee` | 13–15 | 115W / 30Wd / 340G / 120C | 2 | 215 | 720 | 1.2 | 1.1 | 4.2 | Late Saboteur evolution of Poisoner: retains nanite-poison melee vs bio (2.5s stealth grace) AND automatically plants a Heavy Detonator when ordered to attack vehicles/tanks/mechs/buildings (slow 3.5s plant breaks stealth immediately, 28s CD, 1400 anti-armor/structure blast after 3.0s fuse). Swift Footwork, Shadow Stride, Twin Strike -> Dual-Charge (plants 2 charges or spreads nanite poison to +1 adjacent bio). | Railgun Tanks, Combat Walkers, Power Plants, Exo-Troopers // Recon Sensor Drones, Radar Arrays, Swarm Titans, Exo-Breachers |
| `merc_singularity_saboteur` | **Singularity Saboteur** | `merc_assassin_melee` | 16–18 | 160W / 50Wd / 470G / 210C | 2 | 330 | 1100 | 1.15 | 1.2 | 4.3 | Apex Saboteur: retains nanite-poison melee + slow-plant Antimatter Detonator (3.5s plant breaks stealth, 28s CD, 2400 anti-armor/structure blast) on Hover-Dreadnoughts, Colossi, Shield Anchors & Wonders. Swift Footwork, Shadow Stride, Twin Strike -> Dual-Charge / Contagion. | Singularity Colossus, Hover-Dreadnoughts, Shield Anchors, Wonders // Orbital Recon Satellites, Radar, Singularity Vanguards |
| `merc_silenced_hitman` | **Silenced Hitman (Marksman)** | `merc_assassin_ranged` | 7–9 | 65W / 15Wd / 195G / 30C | 2 | 85 | 320 | 4.6 | 8.5 | 4 | Hitman Branch B (Ranged Marksman): silenced ranged kill-shot from stealth (8.5t range, 0 min range). Instant single-target bio kill, revealed immediately on shot, 5.0s OOC re-stealth. Swift Footwork (+15% base speed), Shadow Stride (+20% cloaked speed), Twin Strike -> Piercing Round (kills 1 additional bio unit behind target within 2.0t). | Field Chaplains, Medics, Musketeers, Enemy Sharpshooters // Cuirassiers, Dragoons, Observation Balloons, Artillery |
| `merc_contract_marksman` | **Contract Marksman** | `merc_assassin_ranged` | 10–12 | 85W / 15Wd / 260G / 60C | 2 | 125 | 510 | 4.5 | 9.5 | 4.1 | Modern Ranged Marksman: silenced 9.5t instant bio kill from stealth; revealed immediately on shot; 5.0s OOC re-stealth. Swift Footwork, Shadow Stride, Twin Strike -> Piercing Round (+1 bio kill behind target). | Bazooka/Stinger Squads, Combat Trauma Teams, Tactical Snipers // Radar Arrays, Armored Recon Cars, Tanks, Artillery |
| `merc_phantom_saboteur` | **Phantom Saboteur** | `merc_assassin_ranged` | 13–15 | 115W / 35Wd / 355G / 130C | 2 | 195 | 780 | 4.4 | 10 | 4.2 | Late Saboteur evolution of Marksman: retains 10.0t silenced kill-shot vs bio AND plants Heavy Detonators on vehicles/tanks/mechs/buildings at close range (3.5s slow plant breaks stealth, 28s CD, 1400 anti-armor/structure blast). Swift Footwork, Shadow Stride, Twin Strike -> Piercing Round / Dual-Charge. | Railgun Tanks, Combat Walkers, Psi-Splicers, Power Plants // Recon Sensor Drones, Radar Arrays, Grav-Skimmers |
| `merc_void_saboteur` | **Void Saboteur** | `merc_assassin_ranged` | 16–18 | 160W / 55Wd / 490G / 220C | 2 | 300 | 1180 | 4.3 | 11 | 4.3 | Apex Ranged Saboteur: 11.0t silenced kill-shot vs bio + slow-plant Antimatter Detonator (3.5s plant breaks stealth, 28s CD, 2400 anti-armor/structure blast). Swift Footwork, Shadow Stride, Twin Strike -> Piercing Round / Dual-Charge. | Hover-Dreadnoughts, Singularity Colossi, Shield Anchors, Phase Snipers // Orbital Recon Satellites, Radar, Void Interceptors |
| `merc_sellsword_pike` | **Sellsword Pike-Band** | `merc_raider_specialist` | 4–4 | 20F / 20W / 10Wd / 95G | 1 | 190 | 23 | 1.35 | 1.3 | 3.8 | Fast-training emergency anti-cavalry contract unit.  | Cavalry rushes, Shock Infantry // Archers, Crossbowmen |
| `merc_desert_raider` | **Dune Raider Cavalry** | `merc_raider_specialist` | 5–6 | 40W / 15Wd / 145G | 2 | 250 | 32 | 1.3 | 1 | 6 | Pillages +15 Gold on destroying Civilians or eco buildings.  | Civilians, Archers, Siege // Phalanx, Halberdier |
| `merc_privateer_sapper` | **Privateer Sapper** | `merc_raider_specialist` | 7–9 | 30W / 25Wd / 160G / 50C | 1 | 160 | 280 | 5 | 1.2 | 4.2 | Places powder kegs on Walls, Gates, and Forts.  | Walls, Gates, Bastion Forts // Musketeers, Watchtowers, Cavalry |
| `merc_shock_flamer` | **Trench Flamer Team** | `merc_raider_specialist` | 10–12 | 60W / 20Wd / 190G / 80C | 2 | 340 | 90 | 1.1 | 4.5 | 3.7 | Cone flame AoE ignores Entrench bonus; wrecks buildings.  | Entrenched Infantry, Bunkers, Buildings // Snipers, Tanks, Artillery |
| `merc_rogue_exo` | **Rogue Exo-Mercenary** | `merc_raider_specialist` | 13–15 | 80W / 35Wd / 280G / 140C | 2 | 720 | 140 | 1.2 | 9.5 | 5 | Jump-pack leaps walls/cliffs (25s CD).  | Tanks, Artillery, Power Plants // Combat Walkers, Air, Plasma AoE |
| `merc_void_corsair` | **Void Corsair** | `merc_raider_specialist` | 16–18 | 150W / 60Wd / 440G / 240C | 3 | 1150 | 240 | 1.4 | 10.5 | 7.8 | EMP Disruptor disables a Shield Anchor or Power Plant for 6s (30s CD).  | Shield Anchors, Power Plants, Hover-Dreadnoughts // Laser Point-Defense, Void Interceptors |

---

## 10. Three-Pillar Technology & Upgrade Structure (63 Technologies)

1. **Unit-Line Upgrades & Point Upgrades**: Live directly inside each training building (plus Empire Earth-style in-game **Unit Upgrade Points**: max 2 points per stat + 1 civ bonus = max +3 stat tiers).
2. **Grand Academy (`research_hall`, Age 4)**: Economy, gathering, building, civic, and **Calamity Ward Network** (16t anti-calamity dome).
3. **War Crucible (`war_crucible`, Age 4)**: Global armor/attack/speed, cheap **Keen Watch** (+3t detection), and expensive carried-over **Assassin/Hitman/Saboteur** upgrades (*Shadow Stride*, *Swift Footwork*, *Twin Strike*).

| ID | Age | Cat | Name | Building | Cost (F/W/Wd/S/G/C) | Time(s) | Effect |
|---|---:|---|---|---|---|---:|---|
| `tech_a1_eco` | 1 | economy | **Flint Harvesting** | `granary_silo` | 60F / 30Wd / 50C | 22 | +15% Food gather rate |
| `tech_a1_mil` | 1 | military | **Hardened Spikes** | `cartwright_pit` | 40F / 30W / 21Wd / 40G / 35C | 24 | +20% Spiked Ram-Cart charge damage |
| `tech_a1_util` | 1 | utility | **Clay Water Vessels** | `home_base` | 30W / 24Wd / 40S / 25G / 40C | 24 | +15% Water gather rate & +3 carry load |
| `tech_a2_eco` | 2 | economy | **Quarry Wedges** | `home_base` | 74F / 37Wd / 62C | 24 | +15% Stone gather rate |
| `tech_a2_mil` | 2 | military | **Sinew Bowstrings** | `sling_grounds` | 50F / 37W / 26Wd / 50G / 43C | 26 | +1 range for Archers |
| `tech_a2_util` | 2 | utility | **Dry-Stone Masonry** | `home_base` | 37W / 30Wd / 50S / 31G / 50C | 26 | +20% Wall & Watchtower HP |
| `tech_a3_eco` | 3 | economy | **Surface Smelting** | `home_base` | 92F / 46Wd / 77C | 26 | +15% Copper & Gold gather rate |
| `tech_a3_mil` | 3 | military | **Copper Axles** | `cartwright_pit` | 62F / 46W / 32Wd / 62G / 54C | 28 | +15% War-Cart speed & HP |
| `tech_a3_util` | 3 | utility | **Bridle & Stirrup** | `corral_stables` | 46W / 37Wd / 62S / 39G / 62C | 28 | +10% Cavalry speed |
| `tech_a4_eco` | 4 | economy | **Alloy Plowshares** | `granary_silo` | 114F / 57Wd / 95C | 28 | +20% Farm Food gather rate |
| `tech_a4_mil` | 4 | military | **Phalanx Drill** | `war_camp` | 76F / 57W / 40Wd / 76G / 67C | 30 | +15% Pierce Infantry HP |
| `tech_a4_util` | 4 | utility | **Mercenary Retainers** | `mercenary_guild` | 57W / 46Wd / 76S / 48G / 76C | 30 | -15% Mercenary train time & -10% Mercenary Water cost |
| `tech_a5_eco` | 5 | economy | **Aqueduct Channels** | `home_base` | 142F / 71Wd / 118C | 30 | +20% Water gather rate |
| `tech_a5_mil` | 5 | military | **Composite Laminates** | `sling_grounds` | 94F / 71W / 50Wd / 94G / 83C | 32 | +15% Archer & Horse Archer attack |
| `tech_a5_util` | 5 | utility | **Field Triage** | `field_clinic` | 71W / 56Wd / 94S / 59G / 94C | 32 | +35% Field Clinic heal rate |
| `tech_a6_eco` | 6 | economy | **Deep Shaft Mining** | `research_hall` | 176F / 88Wd / 147C | 32 | +20% Gold, Stone & Copper gather rate |
| `tech_a6_mil` | 6 | military | **Heavy Barding** | `corral_stables` | 118F / 88W / 62Wd / 118G / 103C | 34 | +20% Cavalry HP |
| `tech_a6_util` | 6 | utility | **Machicolations** | `research_hall` | 88W / 71Wd / 118S / 74G / 118C | 34 | +25% Watchtower & Bastion Fort damage |
| `tech_a7_eco` | 7 | economy | **Granulated Powder** | `research_hall` | 218F / 109Wd / 182C | 34 | +15% Copper gather rate & -10% Artillery cost |
| `tech_a7_mil` | 7 | military | **Corning & Pike Drill** | `war_camp` | 146F / 109W / 76Wd / 146G / 127C | 36 | +15% Gun & Pierce Infantry attack |
| `tech_a7_util` | 7 | utility | **Naval Copper Sheathing** | `dockyard` | 109W / 88Wd / 146S / 91G / 146C | 36 | +15% Warship speed & HP |
| `tech_a8_eco` | 8 | economy | **Crop Rotation** | `granary_silo` | 270F / 135Wd / 225C | 36 | +25% Farm Food gather rate |
| `tech_a8_mil` | 8 | military | **Rifled Barrels** | `war_camp` | 180F / 135W / 95Wd / 180G / 158C | 38 | +1.0 range for Gun Infantry & Sharpshooters |
| `tech_a8_util` | 8 | utility | **Military Academy** | `research_hall` | 135W / 108Wd / 180S / 113G / 180C | 38 | +20% Hero aura radius & -20% Hero cooldowns |
| `tech_a9_eco` | 9 | economy | **Steam Pumps** | `research_hall` | 335F / 167Wd / 279C | 38 | +25% Water & Copper gather rate; Wells hold 6 Civilians |
| `tech_a9_mil` | 9 | military | **Breech Mechanisms** | `war_camp` | 223F / 167W / 117Wd / 223G / 195C | 40 | +15% Gun Infantry fire rate |
| `tech_a9_util` | 9 | utility | **Reinforced Concrete** | `research_hall` | 167W / 134Wd / 223S / 140G / 223C | 40 | +30% Fortification HP |
| `tech_a10_eco` | 10 | economy | **Assembly Lines** | `research_hall` | 416F / 208Wd / 347C | 40 | -15% Armor Foundry & Airfield build time |
| `tech_a10_mil` | 10 | military | **Armor-Piercing Shells** | `armor_foundry` | 278F / 208W / 146Wd / 278G / 243C | 42 | +15% Tank attack |
| `tech_a10_util` | 10 | utility | **High-Voltage Grid** | `power_plant` | 208W / 167Wd / 278S / 174G / 278C | 42 | +25% Power Plant output |
| `tech_a11_eco` | 11 | economy | **Synthetic Fertilizers** | `granary_silo` | 516F / 258Wd / 430C | 42 | +25% Food gather rate |
| `tech_a11_mil` | 11 | military | **Combined Arms Doctrine** | `research_hall` | 344F / 258W / 181Wd / 344G / 301C | 44 | +10% attack for Tanks & Infantry fighting within 8 tiles of each other |
| `tech_a11_util` | 11 | utility | **Early-Warning Radar** | `radar_array` | 258W / 206Wd / 344S / 215G / 344C | 44 | +4 Radar detection radius |
| `tech_a12_eco` | 12 | economy | **Automated Extraction** | `research_hall` | 640F / 320Wd / 533C | 44 | +25% Gold, Stone & Copper gather rate |
| `tech_a12_mil` | 12 | military | **Composite Chobham Armor** | `armor_foundry` | 426F / 320W / 224Wd / 426G / 373C | 46 | +20% Heavy Armor HP |
| `tech_a12_util` | 12 | utility | **Guided SAM Lock** | `flak_battery` | 320W / 256Wd / 426S / 267G / 426C | 46 | +20% Anti-Air range & damage |
| `tech_a13_eco` | 13 | economy | **Hydroponic Domes** | `granary_silo` | 793F / 397Wd / 661C | 46 | +30% Food/Bio-Mass gather rate |
| `tech_a13_mil` | 13 | military | **Active Protection Systems** | `armor_foundry` | 529F / 397W / 278Wd / 529G / 463C | 48 | -15% incoming explosive/anti-armor damage on Tanks |
| `tech_a13_util` | 13 | utility | **Optical Counter-Measures** | `research_hall` | 397W / 317Wd / 529S / 331G / 529C | 48 | +3 stealth detection range for Detectors & Towers |
| `tech_a14_eco` | 14 | economy | **Cryo-Deuterium Refining** | `research_hall` | 983F / 491Wd / 819C | 48 | +30% Water/Coolant gather rate |
| `tech_a14_mil` | 14 | military | **Railgun Capacitors** | `armor_foundry` | 655F / 491W / 344Wd / 655G / 573C | 50 | +20% Railgun & Walker attack |
| `tech_a14_util` | 14 | utility | **Nano-Repair Swarms** | `field_clinic` | 491W / 393Wd / 655S / 410G / 655C | 50 | Field Clinics repair mechanical units at +12 HP/s |
| `tech_a15_eco` | 15 | economy | **Quantum Superconductors** | `research_hall` | 1219F / 610Wd / 1016C | 50 | +30% Copper & Gold gather rate |
| `tech_a15_mil` | 15 | military | **Swarm Lattice Link** | `cyber_foundry` | 813F / 610W / 427Wd / 813G / 711C | 52 | +15% Construct & Swarm attack speed |
| `tech_a15_util` | 15 | utility | **Hardened Grid Nodes** | `power_plant` | 610W / 488Wd / 813S / 508G / 813C | 52 | +40% Power Plant HP & +30% output |
| `tech_a16_eco` | 16 | economy | **Antimatter Synthesis** | `power_plant` | 1512F / 756Wd / 1260C | 52 | +40% Power output & -15% Orbital unit cost |
| `tech_a16_mil` | 16 | military | **Gravitic Thrusters** | `airfield` | 1008F / 756W / 529Wd / 1008G / 882C | 54 | +15% Air & Hover unit speed |
| `tech_a16_util` | 16 | utility | **Harmonic Shielding** | `shield_anchor` | 756W / 605Wd / 1008S / 630G / 1008C | 54 | +30% Shield Anchor capacity & -10s recharge |
| `tech_a17_eco` | 17 | economy | **Matter Compilers** | `research_hall` | 1874F / 937Wd / 1562C | 54 | +35% all 5 resource gather rates |
| `tech_a17_mil` | 17 | military | **Relativistic Focusing** | `cyber_foundry` | 1250F / 937W / 656Wd / 1250G / 1093C | 56 | +20% Energy/Singularity damage |
| `tech_a17_util` | 17 | utility | **Warp Logistics** | `home_base` | 937W / 750Wd / 1250S / 781G / 1250C | 56 | -25% unit training time globally |
| `tech_a18_eco` | 18 | economy | **Recursive Fabrication** | `home_base` | 2324F / 1162Wd / 1937C | 56 | +50% Civilian build/repair speed & +25% drop-off |
| `tech_a18_mil` | 18 | military | **Transcendent Overclock** | `cyber_foundry` | 1550F / 1162W / 814Wd / 1550G / 1356C | 58 | +25% HP & ATK for Singularity Avatars |
| `tech_a18_util` | 18 | utility | **Reality Anchor** | `home_base` | 1162W / 930Wd / 1550S / 969G / 1550C | 58 | +40% Wonder & Home Base HP |
| `tech_crucible_keen_watch` | 4 | special_crucible | **Keen Watch** | `war_crucible` | 100F / 80W / 36Wd / 60S / 60C | 25 | Affordable anti-stealth upgrade: +3.0t detection radius for Watchtowers (9->12t), Scout Patrols (10->13t), Bastion Forts (11->14t), and Sensor Drones (13->16t); -25% Scout Patrol train time. |
| `tech_crucible_tempered_plate` | 5 | special_crucible | **Tempered Plate & Munitions** | `war_crucible` | 150F / 100W / 132Wd / 100S / 180G / 220C | 40 | Global +10% HP and +10% Attack for all non-hero military units. |
| `tech_crucible_shadow_stride` | 5 | special_crucible | **Assassin: Shadow Stride** | `war_crucible` | 200W / 120Wd / 350G / 200C | 45 | +20% movement speed while invisible for all Assassin tiers (enables rapid flanking for full-Assassin armies). |
| `tech_crucible_swift_footwork` | 6 | special_crucible | **Assassin: Swift Footwork** | `war_crucible` | 250W / 150Wd / 450G / 250C | 50 | +15% permanent base movement speed for all Assassin tiers (stacks with Shadow Stride & passive escape boost). |
| `tech_crucible_twin_strike` | 7 | special_crucible | **Assassin: Twin Strike** | `war_crucible` | 350W / 240Wd / 700G / 400C | 60 | Carries over across the entire Assassin/Hitman/Saboteur line: Veiled Blade (+1 adjacent bio kill within 1.6t), Poisoner Hitman (Contagion Spreads poison to +1 adjacent bio within 1.8t), Marksman Hitman (Piercing Round kills +1 bio behind target within 2.0t), Saboteur (Dual-Charge / Contagion). |
| `tech_timber_axes` | 1 | economy | **Flint & Copper Logging Axes** | `timber_yard` | 60F / 50Wd / 40C | 22 | +20% Wood gather rate from forests & +3 Wood carry load. |
| `tech_timber_biopolymer` | 13 | economy | **Bio-Polymer Synthesis** | `timber_yard` | 220F / 180W / 260Wd / 260C | 42 | +35% Wood/Composite gather rate & enables Timber Yards to passively synthesize +40 Wood/min when forests are depleted. |
| `tech_faith_iron_will` | 4 | support | **Iron Will (Anti-Conversion)** | `sanctuary` | 100F / 80W / 60Wd / 120G / 40C | 30 | +50% resistance to enemy Priest/Oracle/Psi-Splicer conversion across all units. |
| `tech_academy_calamity_ward` | 4 | civic | **Calamity Ward Network** | `research_hall` | 120F / 100W / 100Wd / 120S / 100G / 100C | 32 | Grand Academies project a 16-tile protective dome that blocks enemy Prophet/Seer Calamities (Tremor, Blight, Ashfall, Gale, Ion Storm, Solar Flare). |

---

## 11. Maps, Game Modes, Diplomacy & Lobby Settings

All values match `/data/maps.json` and `/data/modes.json` exactly.

### Map Sizes (Up to 8 Players)
| Size | Dimensions | Recommended Players | Max Players |
|---|---|---|---:|
| **Tiny** | 96×96 tiles | 2 | 2 |
| **Small** | 128×128 tiles | 2–4 | 4 |
| **Medium** | 160×160 tiles | 4–6 | 6 |
| **Large** | 192×192 tiles | 6–8 | 8 |
| **Huge** | 224×224 tiles | 6–8 | 8 |
| **Gigantic** | 256×256 tiles | 8 | 8 |

### Map Types (10 Scripts + Random)
| ID | Map Type | Description |
|---|---|---|
| `river_valley` | **River Valley** | Signature map: central navigable river with shallow fords, 6-cap riverbank springs, flanking Gold/Copper ridges. |
| `twin_continents` | **Twin Continents** | Two major landmasses separated by a deep sea channel; rewards navy, transports, and air power. |
| `highlands` | **Highland Plateaus** | Multi-tier cliffs with high-ground combat choke points and rich elevated Stone/Gold plateaus. |
| `archipelago` | **Archipelago** | Island clusters with coastal springs and outer-island Gold/Copper treasure islets. |
| `large_islands` | **Large Islands** | Each player/team gets a spacious home island with full starting resources; intense naval & carrier wars. |
| `inland_sea` | **Mediterranean / Inland Sea** | Ring of land encircling a rich central sea; simultaneous land-border and central-navy warfare. |
| `great_plains` | **Great Plains** | Wide open terrain for massive cavalry, tank, and mech battles around contested central Aquifer Wells. |
| `deep_timberlands` | **Deep Timberlands** | Forest-heavy map where chopping depleting Wood corridors opens new flanking lanes across the match. |
| `desert_oases` | **Desert Oases** | Sparse wood and scarce central Water oases ringed by rich Gold/Copper veins — fierce territory fights. |
| `tournament` | **Tournament (Balanced)** | Mathematically mirrored competitive layout with equalized distances to all 6 resources and clean fair choke points. |
| `random` | **Random** | Randomly selects one of the 10 map scripts at match launch. |

### Game Modes, Diplomacy & Single-Player Tools
- **Game Modes**: *Standard Conquest*, *Deathmatch* (10k–15k starting resources), *King of the Hill* (8-min central Monument), *Wonder Race*, *Regicide (Warrior Hero)* (protect your Sovereign Warrior Hero), *Territory / River Control* (>60% Water/Gold hubs for 8 min).
- **Diplomacy & Lobby**: Teams/Alliances, Lock Teams, Stances (*Ally / Neutral / Enemy*), Shared Vision with Allies, **Tribute** (send any of the 6 resources, 10% default tax), Start/End Age (1–18), Pop (**200–1200, default 600**), Reveal Map (*Normal Fog / Explored / All Visible*), Starting Units (*Standard / Nomad / Skirmish Army*), Handicap (`50–150%`), AI Difficulty per slot, Custom Civs / Wonders / Calamities toggles.
- **Single-Player & Tools**: **4-Mission Interactive Tutorial Campaign** (Touch iPad + PC), **6-Mission Original Story Campaign** (*Chronicles of the Iron River*, Ages 1–18), **Scenario/Map Editor** (terrain/resource/unit painter + visual Trigger Editor), **Save/Load**, **Deterministic Replays** (<250 KB/hr), **Post-Match Statistics & Timeline Graphs**, Customizable Hotkeys/Touch Settings, and **Graphics Quality Presets** (*Auto-iPad, Low, Medium, High*).

---

## 12. AI Opponent Behavior

Fair-resource Hierarchical Utility AI (*Easy 0.75x, Normal 1.0x zero cheating, Hard 1.15x, Brutal 1.35x*) strictly obeying Fog of War. Uses **staggered director ticks** (1 director per 4 sim ticks) for zero CPU spikes at 600–1,200 pop.

---

## 13. Controls, Touch/iPad UX, Multi-Build, Drag-Walls, Persistent Orders & Minimal HUD

All bindings match `/data/controls.json` exactly:
- **Touch (1 Finger = Select/Command, 2 Fingers = Camera)**: `All | Military | Civilians` filter bar; double-tap selects all of type on screen (or all military if Military filter is on); 1-finger drag rectangle or freeform lasso; context tap (Move/Attack/Gather/Repair/Populate); minimap-border **`[A]`** Attack-Move (**7.0t** aggro, **6.0t** hard chase leash / **8.0t** corridor max); 2-finger pan & **18–78t** pinch zoom; Control Groups `1–5` (`450 ms` long-press save / tap select / double-tap jump); minimap tap/drag; **zero ability-drag**.
- **Walls (Tap-and-Drag)**: Select Civilians → tap Stone Wall → **tap-and-DRAG** to lay a whole wall line; release places all snapped segments as foundations.
- **Multi-Build**: Civilians' command panel has a **Multi-build** toggle (tap Multi-build → tap building → tap multiple spots until tapping another building, **✓** confirm, or **X** cancel).
- **Auto-Continue Building**: Any Civilian finishing a foundation or wall segment automatically moves to the nearest unfinished friendly foundation/wall within **8.0 tiles** and keeps building.
- **No Auto-Gather-When-Idle + Unobtrusive Idle Counters**: Small **Idle Civ** and **Idle Mil** counter badges cycle one-by-one on tap; with **Multi-select** ON, select **ALL** idle Civilians/Military map-wide (even off-screen) with a visible **Cancel/Deselect** button.
- **Persistent Orders (All 6 Resources including Wood)**: Missing gather targets (felled tree, depleted hunt, full mine) → Civilians finish marching to last location and auto-gather nearest same-type resource within **10.0 tiles** (or idle there); dead/destroyed attack targets → Military holds at last location in **Aggressive Guard Stance**.
- **PC Mirror**: Full mouse + hotkeys (`A`, `S`, `H`, `Tab`, `Shift+Tab`, `Space`, `F1/F2/F4`, `Ctrl+1..9`, `Shift+Click` Multi-build, `Click-Drag` Walls, `QWER/ASDF/ZXCV`).

---

## 14. Art Direction & Free/Legal Web 3D Asset Pipeline

Blends **Empire Earth** grounded realism + **Age of Empires** rich 45° isometric warmth + **subtle StarCraft** sleek sci-fi silhouettes in Eras V–VI + **graphic, detailed, defined edges & rim-lighting** with 8 high-contrast team colors (15–22% silhouette coverage) and **6 distinct regional architecture sets** across the 15 civilizations. Assets use original **glTF 2.0 (`.glb`)** models + **KTX2/Basis** CC0/MIT or AI-generated textures logged in `/docs/ASSETS_LICENSE.md`. At 600–1,200 pop on iPad, far-zoom (55–78t) switches cleanly to **billboard impostors** and **aggregated `InstancedMesh` batches** to hold 60 FPS.

---

## 15. Audio Direction

Grounded procedural/WebAudio foley per damage class + Era-adaptive soundtrack + crisp tactical alerts (Age-Up, Under Attack, Assassin Revealed, Calamity Cast, Silo Launch), fully iOS Safari touch-unlock compliant.
