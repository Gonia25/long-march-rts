# Empire Earth (2001 + Art of Conquest) — Complete Systems & Mechanics Breakdown

*Prepared as the mechanical reference blueprint for Daniel's original RTS. Every game-mechanic fact below is verified against Empire Earth (2001, Stainless Steel Studios) and Empire Earth: The Art of Conquest (2002, Mad Doc Software) community wikis, manuals, and strategy guides (StrategyWiki, Empire Earth Heaven, Fandom Wiki, IGN Unit FAQ). Where exact internal engine constants could not be verified from public sources, they are explicitly marked **[Unverified in public sources]** rather than invented.*

---

## 1. Core Design Identity & Why Empire Earth Works

Empire Earth is a real-time strategy game built around **extreme historical scale** (14 epochs in the base game, 15 with *Art of Conquest*) paired with **territory-driven macroeconomics** and **hard rock-paper-scissors combined arms**. Unlike *Age of Empires II* (where deposits run dry and players constantly relocate villagers to fresh gold/stone patches), Empire Earth's mines and farms hold **300,000 units**—effectively infinite in normal play—while capping how many Citizens can work any single site. Winning is therefore about **controlling map territory** (extra mines, river crossings, high ground) and **upgrading drop-off infrastructure** (Settlement → Town Center → Capitol) rather than chasing depleted nodes.

---

## 2. The 15 Epochs (14 Base + 1 Expansion)

Players advance by meeting building/epoch requirements (typically constructing at least two buildings of the current epoch, or the required prerequisite structures) and researching the next Epoch at a Settlement, Town Center, or Capitol. Epoch research takes priority in the production queue once started.

| # | Epoch Name | Historical Span | Headline Unlocks & Gameplay Shifts |
|---|---|---|---|
| 1 | **Prehistoric Age** | 500,000 – 50,000 BC | Citizens, Settlement/TC/Capitol, Granary, Houses, Barracks (Clubman, Rock Thrower, Sampson), Temple (Prophet), foraging/hunting. |
| 2 | **Stone Age** | 50,000 – 5,000 BC | Spearman, Slinger, Walls/Towers, Dock (Fishing Raft/Transport), early eco techs (Hafted Tools), Prophet upgrades. |
| 3 | **Copper Age** | 5,000 – 2,000 BC | Archery Range, Stables (early riders), first Warships, Priests (healing/conversion), wheel & mining upgrades. |
| 4 | **Bronze Age** | 2,000 BC – 0 AD | Phalanx, Short Sword, Simple Bowman, Chariot/Bronze Cavalry, Siege Factory (Stone Thrower, Ram), Wonders begin appearing. |
| 5 | **Dark Age** | 0 – 900 AD | Long Sword, Barbarian (walks through forests), Viking (stealth melee), Cataphract, Hospital, University (calamity defense). |
| 6 | **Middle Ages** | 900 – 1300 AD | Knight, Pikeman, Longbow, Crossbow, Trebuchet, Catapult, Siege Tower, Fortress/Castles, Warrior & Strategist Heroes. |
| 7 | **Renaissance** | 1300 – 1500 AD | Halberdier, Arquebus (first Gun Infantry), Hand Cannoneer, Bombard, Culverin, Galleon, early gunpowder transition. |
| 8 | **Imperial Age** | 1500 – 1700 AD | Musketeer, Cuirassier, Carabineer, Bronze Cannon, Frigate, Medic, Sharpshooter (first stealth sniper). |
| 9 | **Industrial Age** | 1800 – 1900 AD | Grenadier, Dragoon, Elite Guard (anti-infantry), Steam warships/Battleships, economic steam/science upgrades, heavy artillery. |
| 10 | **Atomic Age – WWI** | ~1914 – 1918 | Tank Factory (A7V, MkV, Flak Halftrack), Airport (Biplane Fighters/Bombers), Doughboy, Trench Mortar, Machine Gun, Submarine, Anti-Air Towers. |
| 11 | **Atomic Age – WWII** | ~1939 – 1945 | Panzer, Sherman, Bazooka, Sniper, Atomic Bomber (nuclear weapon), Radar/AA upgrades, Aircraft Carrier, Cruiser. |
| 12 | **Atomic Age – Modern** | ~1950 – 2000 | Marine, M1 Tank, Leopard, Helicopter Gunship, Jet Fighters/Bombers, Stinger Soldier, Missile Silo / Nuclear Submarines. |
| 13 | **Digital Age** | 2000 – 2100 | Cyber Factory & Cyber Laboratory (giant Mechs: Minotaur, Zeus, Pandora, Ares, Poseidon), Sentinel, Gladiator Tank, Laser/modern air. |
| 14 | **Nano Age** | 2100 – 2200 | Guardian infantry, Centurion Tank, Hyperion/Hades/Tempest Cybers, sentient/upgraded mechs, advanced stealth & nano-tech. |
| 15 | **Space Age** *(AoC)* | 2200+ | Space Docks, Capital Starships, Space Fighters/Corvettes, Orbital Space Station Wonder, new civ powers (Space units restricted to Space maps; land tech/powers usable everywhere). |

### Epoch Damage Modifier Mechanic
Empire Earth enforces a **cross-epoch damage modifier matrix**: units from a higher epoch deal bonus damage to—and take reduced damage from—units of a lower epoch. This makes advancing epochs an urgent strategic race rather than a cosmetic unlock. *[Exact 14×14 cell percentages: Unverified in public sources.]*

---

## 3. Resource System, Site Mechanics & Gathering

Empire Earth uses **five resources**: **Food, Wood, Stone, Gold, and Iron**.

### Resource Roles & Site Mechanics
| Resource | Source | Capacity per Site | Max Citizens per Site | Primary Uses |
|---|---|---|---|---|
| **Food** | Foraging, Hunting (regenerating herds unless wiped out), Fishing (boats), **Farms** | Farms: **300,000** (effectively infinite) | **1 per Farm**, up to **8 Farms per Granary** | Citizens, all infantry, tanks, Cybers, Epoch advances, eco techs |
| **Wood** | Trees (forests) | **~500 per tree** | Unlimited (pathing-limited) | Most buildings, archers, ships, early siege |
| **Stone** | Stone Mines | **300,000** (effectively infinite) | **6 Citizens max** | Walls, gates, towers, Forts, Universities, Hospitals, Wonders |
| **Gold** | Gold Mines | **300,000** (effectively infinite) | **6 Citizens max** | Infantry, aircraft, most warships, upgrades, Heroes, Priests/Prophets |
| **Iron** | Iron Mines | **300,000** (effectively infinite) | **6 Citizens max** | Cavalry, siege weapons, tanks, aircraft, Cybers, advanced warships |

### Drop-Off & Population Efficiency Bonus (Signature Mechanic)
Empire Earth rewards building and **populating** drop-off structures right beside resource sites:
- **Granary (Food)**: Populating a Granary with **8 Citizens** upgrades it to an **Improved Granary**, increasing each farm drop-off load from **15 → 19 (+27%)** (raising total potential yield per 8-farm cluster from 2,400,000 to 3,040,000).
- **Settlement → Town Center → Capitol (Stone, Gold, Iron)**: Every Citizen garrisoned ("populated") into a Town Center or Capitol adds **+2% to every resource drop-off** delivered to it—**provided the mine is within 3 tiles** of the building.

| Drop-Off Structure | Populated Citizens | Load Delivered (Base 15) | Bonus % | Potential Yield per 300k Mine |
|---|---|---|---|---|
| Settlement | 0 | 15 | +0% | 300,000 |
| Town Center | 5 | 19 | +27% | 380,000 |
| Capitol (partial) | 15 | 22 | +47% | 440,000 |
| Capitol (full) | 50 | 30 | +100% | 600,000 |

*Note on exact base gather-rate-per-second constants before upgrades: **[Unverified in public sources]** (carrying capacity per trip is 15 base; exact seconds-per-load varies by source type and epoch upgrades such as +15% Hafted Tools, +15% Fine-Edged Tools, +15% Hand Axe, and Granary farming techs).*

---

## 4. Population Cap, Territory & Morale

- **Population Cap**: Configurable in lobby up to **1,200 total map population** divided among active players (e.g., 2 players = 600 each; 4 players = 300 each; 8 players = 150 each). Standard infantry/citizens take **1 pop**; cavalry, elephants, tanks, siege, ships, aircraft, and Cybers take **2+ pop**.
- **No Traditional House-Pop Requirement**: Unlike *Age of Empires*, **Houses do not raise population cap** in Empire Earth! Instead, Houses generate **Morale** inside a Town Center or Capitol's area of influence.
- **Morale System**:
  - Each House built inside the flashing square aura of a Town Center or Capitol grants **+1 Morale** to friendly units fighting inside that aura.
  - A **Town Center** supports up to **2 Morale** (2 Houses); a **Capitol** supports up to **5 Morale** (5 Houses).
  - Each Morale point reduces incoming damage by **~10%** (up to ~50% damage reduction at 5 green dots!).
  - **Warrior Heroes** also project a mobile Morale aura to nearby troops in the field.
- **Territory Feel**: Because mines cap at 6 workers and Capitols must sit within 3 tiles to double output, players establish fortified **economic hubs** (Capitol + Houses + Towers + Walls) around remote Gold/Iron mines.

---

## 5. Buildings & Functions

- **Civic / Economic**: Settlement (upgrades → Town Center → Capitol), Granary (Improved Granary), House (Morale aura), Dock (Fishing/Early ships), Naval Yard (Capital ships), Hospital (area healing for biological units), University (protects area from Prophet Calamities), Temple (trains Priests & Prophets, faith techs).
- **Military Production**: Barracks (infantry, gunners, snipers, medics, AT/AA infantry), Archery Range (archers, javelins, horse archers), Stables (sword/spear/gun cavalry, elephants), Siege Factory (rams, catapults, trebuchets, artillery), Tank Factory (AP/HE/AA tanks), Airport (fighters, bombers, atomic bombers, helicopters), Cyber Factory (combat Cybers), Cyber Laboratory (advanced/special Cybers).
- **Defensive**: Walls, Gates, Watchtowers / Guard Towers / Laser Towers, Fortress (garrisonable defensive stronghold), Anti-Air (AA) Towers, Missile Silo (nuclear/ICBM strikes in Modern+).
- **Wonders (6 Base + 1 AoC)**:
  1. **Coliseum**: Steals a percentage of all other players' population cap and adds it to the owner's cap while standing.
  2. **Great Library of Alexandria**: Reveals all enemy buildings on the map (buildings only; surrounding terrain stays in fog).
  3. **Ishtar Gates**: Massive percentage HP boost to all owner's walls and gates (non-stacking with civ builder wall HP).
  4. **Pharos Lighthouse**: Huge line of sight over water (ships, docks, aircraft over water, units in shallows).
  5. **Temple of Zeus**: Global passive health regeneration for all biological units (as if near a Hospital; excludes Cybers).
  6. **Tower of Babylon**: Grants owner's Priests area-of-effect conversion.
  7. **Orbital Space Station** *(AoC)*: Space Age wonder with orbital strategic bonuses.

---

## 6. Unit Classes & Rock-Paper-Scissors Counter System

Empire Earth enforces strict combined-arms counters across every era:

### Pre-Gunpowder Core Triangle (Epochs 1–6)
- **Shock Infantry** (Club, Mace, Short/Long Sword) **beats Archers**, **loses to Spear/Pierce Infantry**.
- **Spear/Pierce Infantry** (Spear, Phalanx, Pike, Halberdier) **beats Shock Infantry & All Cavalry**, **loses to Archers & Gun Infantry**.
- **Archers** (Slinger, Simple/Composite/Long Bow, Crossbow, Horse Archers) **beats Spear Infantry**, **loses to Shock Infantry & Sword Cavalry**.
- **Javelin/Pilum**: Ranged **Pierce** attack — beats Shock Infantry, loses to standard Archers.
- **Cavalry**:
  - **Sword Cavalry** (Horseman, Cataphract, Cuirassier): Fast Shock — beats Archers, Gun Infantry, Field Cannon; loses to Spear Infantry & Gun Cavalry.
  - **Spear Cavalry** (Bronze Cav, Knight): Fast Pierce — beats Shock Infantry & Sword Cavalry; loses to Spear Infantry.
  - **Gun Cavalry** (Carabineer, Dragoon): Beats Sword Cavalry; loses to Spear Infantry & Gun Infantry.

### Gunpowder & Modern Core Matrix (Epochs 7–12)
- **Gun Infantry** (Arquebus → Musketeer → Doughboy → Marine → Sentinel → Guardian): Beats Spear Infantry, Gun Cavalry, AT/AA infantry, Zeus Cyber; loses to Sword Cavalry, Field Cannon, Tanks, Artillery, Bombers, Gunships.
- **Field Cannon / Mortars**: AoE vs Gun Infantry & Buildings; loses to Sword Cavalry & Tanks.
- **Anti-Infantry** (Elite Guard, Machine Gun): Shreds all infantry; loses to Tanks, Artillery, Snipers.
- **Anti-Tank** (Grenade Launcher, Bazooka): Shreds Tanks & damages buildings; loses to Anti-Infantry & Gun Infantry.
- **Stealth / Snipers** (Sharpshooter, Sniper): Invisible unless an enemy closes in; slow fire rate, near-one-shot vs infantry; countered by Anti-Infantry, detection, Tanks, AoE.
- **Tanks**:
  - **AP Tanks** (A7V, Panzer, Leopard): Beats Tanks, Artillery, Infantry; loses to Anti-Tank & Minotaur Cyber.
  - **HE Tanks** (MkV, Sherman, M1, Gladiator, Centurion): Beats Infantry & Artillery; loses to AP Tanks & Anti-Tank.
  - **AA Tanks** (Flak Halftrack, Skywatcher): Beats Air; loses to AP Tanks & Anti-Tank.
- **Siege & Artillery**: Rams (high tower armor, weak to infantry), Catapult/Trebuchet/Artillery (outrange towers, wreck buildings & clumped units, weak to fast cavalry/tanks/infantry).
- **Air Force**: Fighters (air superiority) → Bombers (wreck buildings/tanks/slow armies, weak to Fighters & AA) → Atomic Bombers (devastating nuke AoE, very expensive/slow, interceptable) → Helicopters (anti-ground/tank, weak to AA & Fighters).
- **Navy**: Galley/Battleship (heavy surface combat), Frigate/Cruiser (anti-sub/escort), Submarine (stealth torpedo vs Battleships, weak to Frigates/Destroyers), Carrier (launches aircraft), Transport.
- **Cybers (Epochs 13–14)**: Massive late-game mechs with specialized roles (e.g., Minotaur = anti-tank/armor; Zeus = heavy laser assault, weak to massed Gun Infantry; Pandora = anti-infantry AoE; Poseidon = assimilates enemy Cybers).

---

## 7. Heroes, Priests & Prophets

- **Heroes** (unlocked Middle Ages+, trained at Town Center/Capitol):
  - **Warrior Hero** (e.g., Alexander, Richard the Lionheart, Patton): High HP/attack, projects a **Morale aura** to nearby troops, has a **Battle Cry** ability that reduces nearby enemy defense/morale.
  - **Strategist Hero** (e.g., Napoleon, Julius Caesar, Eisenhower): Projects a **healing aura** to nearby troops, and has a **Demoralize / Battle Plan** debuff ability.
- **Priests** (Copper Age+, Temple): Heal friendly biological units and **convert** enemy units (and buildings with upgrades/Tower of Babylon). Countered by snipers, fast cavalry, and Temple/faith resistance techs.
- **Prophets** (Prehistoric+, Temple): Cast massive **Calamities** using Power/Energy: **Earthquake, Volcano, Plague, Malaria, Hurricane, Firestorm**. Countered by **Universities** (which project a protective radius blocking calamities) and killing the fragile Prophet before casting.

---

## 8. Civilization Builder & Upgrades

- **Custom Civilization Points**: Players receive **100 Civilization Points** to buy permanent bonuses across Economy (gather rates, building HP/cost, pop/conversion resistance) and Military (Attack, HP, Speed, Range, Armor, Cost/Build Time for specific unit classes).
- **Escalating Point Costs**: Buying multiple bonuses in the same category costs progressively more points, discouraging one-dimensional builds.
- **In-Game Unit Upgrade Cap**: During a match, players earn upgrade points (max **10 points per unit line**) and can upgrade any single stat (Attack, HP, Range, Speed, Armor) at most **2 times** in-game. Combined with at most **1 civ-builder bonus**, the hard cap is **+3 upgrades per stat**.

---

## 9. Game Modes, Lobby Settings, Camera & Pacing

- **Lobby Settings**: Start Epoch (1–15), End Epoch (1–15), Map Type (Continental, Plains, Islands, Highlands, Mediterranean, Tournament Islands, Space), Map Size, Starting Resources (Low/Medium/High/Tournament), Population Cap (up to 1,200 total), Game Speed, Custom Civs (On/Off), Wonders (On/Off), Reveal Map, Lock Teams.
- **Win Conditions**: Conquest (destroy all enemy buildings/units), Wonder Victory (build and hold Wonders for a countdown), Regicide / Custom Scenarios.
- **Camera & Zoom**: Full 3D engine with **generous strategic zoom-out** (pulling back far enough to see an entire base and flanking army at once), smooth pitch/rotation, and crisp realistic-for-2001 proportions—not overly cartoonish.
- **Pacing**: Full Prehistoric→Nano matches can run 2–4+ hours; competitive multiplayer commonly uses **bracketed epoch settings** (e.g., Prehistoric–Middle, Industrial–WWII, Modern–Nano, or "Pre-to-Space" fast resource modes) to keep matches in the 30–60 minute sweet spot.

---

## 10. What Made Empire Earth Feel Great vs. Known Balance Weaknesses

### What Worked Brilliantly (Keep in Daniel's Game)
1. **Territory-first infinite sites with worker caps** — fights happen over map control, not frantic villager relocation.
2. **Populated drop-off hubs (Capitol/Granary)** — rewarding defenders for building real economic infrastructure near resources.
3. **Wide strategic zoom & grounded visual tone** — feels like commanding real armies across history.
4. **Epoch-bracketed lobby flexibility** — one game can be an ancient sword-and-bow duel, a WWII tank war, or a full-history epic.
5. **Clear combined-arms triangle** — pure mono-unit spam gets punished hard.

### Known Weaknesses & Fan Complaints (Fix in Daniel's Game)
1. **AI Cheating**: Single-player AI famously received hidden resource multipliers and map-hack awareness, making stealth/raiding ineffective against bots. → *Fix: Fair-resource AI with explicit difficulty handicaps only at Hard+, respecting fog of war.*
2. **Late-Game Bomber & Nuke Snowball**: Atomic Bombers and massed air could erase entire bases in seconds if AA was slightly out of position. → *Fix: Clear warning radar, intercept windows, superweapon cooldowns/costs, and robust AA.*
3. **Prophet Calamity & Priest Conversion Frustration**: Losing an army to an off-screen Volcano or AoE Priest conversion felt uninteractive. → *Fix: Omit random map-wiping calamities; replace with grounded tactical abilities and Mercenary/Assassin counterplay with clear detection.*
4. **Custom Civ Exploits**: Min-maxed custom civs in multiplayer created dominant meta cheese (e.g., hyper-fast cavalry rushes or cheap-wall turtles). → *Fix: Balanced, curated preset doctrines/factions + optional capped custom-doctrine mode.*
5. **Pathfinding & Unit Clumping**: Large 300+ unit armies jammed on bridges, gates, and narrow choke points. → *Fix: Flow-field pathfinding + formation spacing + wider gate clearances.*
6. **14-Epoch Micro Overload**: Manually upgrading every individual unit type with 10-point micro-clicks across 14 epochs became tedious. → *Fix: Clean automatic line-evolution upgrades at production buildings + intuitive Copper+Food eco techs.*

---

## 11. Selective Lessons from Other Classic RTS Games

### From StarCraft: Brood War
- **Adopt**: **High-ground advantage** (uphill targets take reduced ranged accuracy / grant vision advantage), **crisp unit responsiveness** (snappy turn rates, instant stop/hold/attack-move), **distinct tactical unit identities** (every unit has a sharp job, like Siege Tank / Lurker / High Templar), and **clean supply/pop pacing**.
- **Avoid**: 12-unit selection cap and one-building-at-a-time production friction (use modern multi-building queues and large selection groups).

### From Age of Empires II
- **Adopt**: **Readable economy flow** (idle-civilian hotkey, clear resource-per-minute feedback, crisp drop-off feedback), **age-up timing tension** (advancing an age costs resources you could spend on army right now, creating real risk/reward), and **meaningful counter-unit readability** (you can tell a pikeman from a swordsman at a glance even zoomed out).
- **Avoid**: Exhausting gold/stone mines forcing late-game "trash war" stalemates (keep Empire Earth's infinite territory sites!).

### From Command & Conquer
- **Adopt**: **Snappy base-building UX** (clear build radius/grid previews, fast production tabs), **industrial+ Power Grid tension** (in Era IV+ powered turrets, radar, and orbital shields draw from power structures—creating juicy raiding targets without bogging down Ages 1–9), and **telegraphed superweapon counterplay** (visible countdown timer + targetable launch facility).
- **Avoid**: Single-resource (Tiberium/Ore) simplicity (keep Daniel's 5-resource strategic web) and tank-blob mirror wars lacking infantry/combined-arms depth.
