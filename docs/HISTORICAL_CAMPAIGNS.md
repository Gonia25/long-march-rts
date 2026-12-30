# Historical Campaigns

These campaigns are **in addition to** the original story campaign *Chronicles of the Iron River* in `data/campaign.json`. They cover all 18 ages with real history through the present and grounded extrapolation afterward.

Machine-readable data: [`data/campaign_historical.json`](../data/campaign_historical.json).

## Design rules

- 8 campaigns, 4-6 missions each, chronological, no age gaps.
- Playable sides map to the closest civ in `data/civilizations.json` and to a 100-point historical preset using `data/civ_bonus_pool.json`.
- Only existing unit, building, tech, mercenary, and map ids are referenced. Unique historical units are data-driven variants of existing lines.
- Each age has one skirmish Warrior Hero. Campaign heroes are separate, stronger entries with must-survive and respawn rules.
- Briefings are 120-250 words. Historical notes flag limits of the evidence and, for future missions, that the events are speculative.

## Skirmish Warrior Heroes (Ages 1-18)

| Age | Skirmish id | Name | Campaign hero id |
|---:|---|---|---|
| 1 | `hero_a1` | Scorpion II of Hierakonpolis | `hero_scorpion_ii_campaign` |
| 2 | `hero_a2` | Narmer, Unifier of the Two Lands | `hero_narmer_campaign` |
| 3 | `hero_a3` | Sargon of Akkad | `hero_sargon_campaign` |
| 4 | `hero_a4` | Alexander the Great | `hero_alexander_campaign` |
| 5 | `hero_a5` | Gaius Julius Caesar | `hero_caesar_campaign` |
| 6 | `hero_a6` | Richard I of England | `hero_richard_i_campaign` |
| 7 | `hero_a7` | Mehmed II the Conqueror | `hero_mehmed_ii_campaign` |
| 8 | `hero_a8` | Napoleon Bonaparte | `hero_napoleon_campaign` |
| 9 | `hero_a9` | Ulysses S. Grant | `hero_grant_campaign` |
| 10 | `hero_a10` | Mustafa Kemal | `hero_kemal_campaign` |
| 11 | `hero_a11` | George S. Patton | `hero_patton_campaign` |
| 12 | `hero_a12` | H. Norman Schwarzkopf | `hero_schwarzkopf_campaign` |
| 13 | `hero_a13` | Colonel Mei-Lin Voss | `hero_voss_campaign` |
| 14 | `hero_a14` | Major Kenji Okada | `hero_okada_campaign` |
| 15 | `hero_a15` | Captain Imani Okoye | `hero_okoye_campaign` |
| 16 | `hero_a16` | Commander Leila Haddad | `hero_haddad_campaign` |
| 17 | `hero_a17` | Marshal Tomas Varga | `hero_varga_campaign` |
| 18 | `hero_a18` | Warden Sera Chen | `hero_chen_campaign` |

The original story campaign keeps its own fictional heroes as campaign-only entries in `data/campaign.json` (`story_campaign_heroes`).

## Schema

See the `schema` object in `data/campaign_historical.json`. Required mission fields: `id`, `name`, `date`, `location`, `age_start`, `age_end`, `playable_civ_preset`, `closest_civ_id`, `hero_campaign_id`, `skirmish_hero_id`, `map`, `starting_resources`, `starting_forces`, `starting_buildings`, `objectives`, `triggers`, `enemy_ai`, `briefing`, `historical_note`.

## Historical civ presets

| Id | Name | Closest civ | Bonuses | Points |
|---|---|---|---|---:|
| `hciv_nile` | Nile Kingdoms | `civ_valen` | `eco_food_20`, `eco_water_20`, `mil_navy_hp_25`, `mil_navy_cost_20`, `mil_priest_energy_25` | 100 |
| `hciv_akkad` | Akkadian Empire | `civ_solari` | `eco_food_20`, `eco_stone_20`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_priest_energy_25` | 100 |
| `hciv_macedon` | Macedon | `civ_solari` | `eco_food_20`, `eco_conv_resist_40`, `mil_cav_spd_15`, `mil_cav_hp_20`, `mil_hero_hp_25` | 100 |
| `hciv_persia` | Achaemenid Persia | `civ_dunes` | `eco_food_20`, `eco_conv_resist_40`, `mil_ranged_rng_15`, `mil_ranged_atk_20`, `mil_hero_hp_25` | 100 |
| `hciv_rome` | Roman Republic | `civ_redmarch` | `eco_food_20`, `eco_conv_resist_40`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_siege_rng_15` | 100 |
| `hciv_gaul` | Gallic Coalition | `civ_alder` | `eco_food_20`, `eco_wood_20`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_hero_hp_25` | 100 |
| `hciv_norman` | Duchy of Normandy | `civ_drakkar` | `eco_food_20`, `eco_wood_20`, `mil_inf_hp_20`, `mil_navy_hp_25`, `mil_navy_cost_20` | 100 |
| `hciv_crusader` | Crusader Host | `civ_bastion` | `eco_food_20`, `eco_stone_20`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_navy_hp_25` | 100 |
| `hciv_ottoman` | Ottoman Empire | `civ_redmarch` | `eco_food_20`, `eco_stone_20`, `mil_siege_rng_15`, `mil_siege_atk_25`, `mil_hero_hp_25` | 100 |
| `hciv_france` | Revolutionary and Imperial France | `civ_solari` | `eco_food_20`, `eco_build_time_20`, `mil_siege_rng_15`, `mil_siege_atk_25`, `mil_hero_hp_25` | 100 |
| `hciv_britain` | Great Britain | `civ_drakkar` | `eco_food_20`, `eco_wood_20`, `mil_inf_hp_20`, `mil_navy_hp_25`, `mil_navy_cost_20` | 100 |
| `hciv_union` | United States (Union) | `civ_solari` | `eco_food_20`, `eco_stone_20`, `mil_ranged_atk_20`, `mil_navy_hp_25`, `mil_navy_cost_20` | 100 |
| `hciv_ottoman_republic` | Ottoman and Nationalist Turkey | `civ_bastion` | `eco_food_20`, `eco_conv_resist_40`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_ranged_atk_20` | 100 |
| `hciv_usa_ww2` | United States (1944) | `civ_ferrum` | `eco_food_20`, `eco_build_time_20`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_navy_hp_25` | 100 |
| `hciv_coalition_1991` | Desert Storm Coalition | `civ_zephyria` | `eco_food_20`, `eco_conv_resist_40`, `mil_cav_spd_15`, `mil_cav_hp_20`, `mil_hero_hp_25` | 100 |
| `hciv_pacific_2041` | Pacific Defense Coalition | `civ_nexus` | `eco_food_20`, `eco_stone_20`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_navy_cost_20` | 100 |
| `hciv_arctic_2066` | Arctic Compact | `civ_aether` | `eco_food_20`, `eco_build_time_20`, `mil_inf_hp_20`, `mil_inf_cost_15`, `mil_hero_hp_25` | 100 |
| `hciv_sahel_2084` | Sahel Water Compact | `civ_nexus` | `eco_food_20`, `eco_stone_20`, `mil_inf_hp_20`, `mil_inf_atk_20`, `mil_navy_cost_20` | 100 |
| `hciv_tether_2112` | Tether Authority | `civ_aether` | `eco_food_20`, `eco_build_time_20`, `mil_inf_hp_20`, `mil_inf_cost_15`, `mil_hero_hp_25` | 100 |
| `hciv_cycler_2149` | Cycler Compact | `civ_aether` | `eco_food_20`, `eco_build_time_20`, `mil_inf_hp_20`, `mil_inf_cost_15`, `mil_hero_hp_25` | 100 |
| `hciv_wardens_2188` | Core Wardens | `civ_aether` | `eco_food_20`, `eco_build_time_20`, `mil_inf_hp_20`, `mil_inf_cost_15`, `mil_hero_hp_25` | 100 |

## Campaigns

### The Two Crowns

- **Id:** `hc_two_crowns`
- **Ages:** 1, 2, 3
- **Playable side:** Upper Egypt, then Akkad
- **Summary:** From Predynastic Hierakonpolis to Sargon's conquest of Sumer, this campaign covers the Hearth, Flint, and Smelt Ages with the first historically named warrior-kings of the Nile and Mesopotamia.

#### The Scorpion's Mace

- **Id:** `hc_two_crowns_1`
- **Date:** c. 3200 BC
- **Location:** Hierakonpolis and the Upper Egyptian nomes, Nile Valley
- **Ages:** 1
- **Playable civ:** `hciv_nile` (closest `civ_valen`)
- **Hero:** `hero_scorpion_ii_campaign` / skirmish `hero_a1`
- **Map:** small / river_valley. Hierakonpolis sits on the west bank. Rival nome camps occupy the east bank and the northern bend toward Naqada.
- **Terrain:** Narrow Nile floodplain between desert ridges; papyrus marsh on the west bank. Rivers: Single navigable Nile channel with two shallow fords. Coasts: None; inland river valley.
- **Primary objectives:** Keep Scorpion II alive.; Secure both Nile fords.; Destroy the rival nome Home Base on the east bank.
- **Secondary objectives:** Build a Timber Yard beside the southern grove.; Train four additional Clubmen before the second raid.
- **Enemy AI:** aggressive_raider (normal). Harass Civilians at the near ford with Clubmen. Keep Rock Slingers behind the east-bank camp. Counterattack if the player crosses without a formed escort.

The Nile is still a chain of rival nomes, not yet one kingdom. At Hierakonpolis a ruler later remembered as Scorpion II appears on a ceremonial macehead, already shown as a fighting king who cuts canals and dominates captives. Archaeology cannot give us a modern campaign diary, and some scholars even wonder whether Scorpion and Narmer were the same man under two names. What the ground does show is a powerful Upper Egyptian center, a floodplain that rewards control of water and grain, and a political world in which force decided who spoke for the valley. You command that Upper Egyptian host in the Hearth Age. Clubmen, slingers, and a handful of Civilians must hold the fords, keep the king alive, and break the east-bank camp before rival chiefs can close the river. Treat the macehead as propaganda carved in stone, then fight the kind of local war that made such propaganda possible. If Hierakonpolis falls, the later story of the Two Lands never begins.

*Historical note:* Scorpion II is known mainly from the Scorpion Macehead found at Hierakonpolis. The dating is approximate, and the identification with Narmer remains debated. The mission treats him as a Predynastic Upper Egyptian war-leader, not as a fully documented conqueror of a named battle.

#### Narmer's Palette

- **Id:** `hc_two_crowns_2`
- **Date:** c. 3100 BC
- **Location:** Nile Valley from Hierakonpolis toward the Delta approaches
- **Ages:** 2
- **Playable civ:** `hciv_nile` (closest `civ_valen`)
- **Hero:** `hero_narmer_campaign` / skirmish `hero_a2`
- **Map:** medium / river_valley. Upper Egyptian camp in the south. Northern strongholds sit among marsh and papyrus near the Delta approaches.
- **Terrain:** Long floodplain widening toward marsh; desert escarpment on both sides. Rivers: Nile runs south to north with three fords and a marsh channel. Coasts: Delta marsh at the northern edge, not open sea.
- **Primary objectives:** Keep Narmer alive.; Advance the Flint Age host downriver.; Capture or destroy the northern Home Base.
- **Secondary objectives:** Build a River Dock and two Fishing Rafts.; Raise a Watchtower at the middle ford.
- **Enemy AI:** defensive_missile (normal). Hold archers in the marsh with spear screens. Raid the player's fishing line if the dock is left unguarded. Commit the reserve only when the Home Base is threatened.

The Narmer Palette is not a newspaper. It is royal art: a king in the White Crown smites a kneeling foe, while on the other face he wears the Red Crown and inspects bound enemies. Later Egyptian tradition remembered a unification of Upper and Lower Egypt, and Narmer stands at the head of that tradition around 3100 BC. Historians still argue how complete or sudden that unification was. Fortified centers, royal tombs, and the spread of Upper Egyptian styles into the north show a real political transformation, even if the palette compresses years of fighting into a single ritual blow. You lead Narmer's Flint Age host downriver. Spearmen, bowmen, and river craft must force the fords, clear marsh ambushes, and take the northern seat of power. Keep the king alive; Egyptian kingship in this age is personal, and a fallen ruler unravels the host. Win the valley, and the Two Lands can be ruled as one crown. Lose him, and the palette becomes only a beautiful object with no kingdom behind it.

*Historical note:* Narmer is attested on the Narmer Palette and contemporary labels. The unification of Egypt was a process, not a single dated battle. The mission follows the traditional association of Narmer with that process while remaining honest about the limits of the evidence.

#### Lugal-zage-si's League

- **Id:** `hc_two_crowns_3`
- **Date:** c. 2334 BC
- **Location:** Sumer, between Uruk, Umma, and the road to Akkad
- **Ages:** 3
- **Playable civ:** `hciv_akkad` (closest `civ_solari`)
- **Hero:** `hero_sargon_campaign` / skirmish `hero_a3`
- **Map:** medium / river_valley. Akkadian camp in the north. Uruk and allied Sumerian towns hold the southern canal junctions.
- **Terrain:** Irrigated alluvium, canal banks, mudbrick towns, date groves. Rivers: Euphrates branch and two irrigation canals with crossings. Coasts: None.
- **Primary objectives:** Keep Sargon alive.; Break Lugal-zage-si's canal line.; Take the southern Home Base representing Uruk's field camp.
- **Secondary objectives:** Capture the central copper seam.; Destroy both enemy War-Carts.
- **Enemy AI:** walled_defender (normal). Hold spear walls at canal crossings. Use War-Carts against exposed archers. Fall back behind Watchtower fire if the outer town is lost.

Sargon of Akkad rose in a Sumer already crowded with ambitious kings. Lugal-zage-si of Umma had taken Uruk and claimed lordship over the southern cities. Sargon's later inscriptions say he defeated Lugal-zage-si, cast him in a neck-stock, and led him to the gate of Enlil at Nippur. Behind the royal boast lies a real shift: a northern Akkadian power broke the Sumerian city-leagues and began the first empire that tried to rule both the irrigated south and the roads beyond. You fight that opening war in the Smelt Age. Copper axemen, composite-style archers, and the first scout riders must force canal crossings against spear walls and early war-carts. Sargon has to survive; Akkadian kingship is built around the conqueror in the field. Take the southern camp that stands for Uruk's resistance, and the road into Sumer opens. Fail, and the city-states remain a patchwork that no Akkadian king can tax or garrison.

*Historical note:* Sargon’s victory over Lugal-zage-si is known from later royal inscriptions, including Old Babylonian copies. Exact battlefield topography is not recoverable. The mission places the campaign on the Sumerian canal plain where that war was fought.

#### Thirty-Four Battles

- **Id:** `hc_two_crowns_4`
- **Date:** c. 2330 BC
- **Location:** Sumerian city belt: Ur, Lagash, and Umma
- **Ages:** 3
- **Playable civ:** `hciv_akkad` (closest `civ_solari`)
- **Hero:** `hero_sargon_campaign` / skirmish `hero_a3`
- **Map:** medium / highlands. Three enemy towns form a triangle. Akkadian camp sits on the northern road.
- **Terrain:** Low tells and walled towns on a flat plain; raised canal dikes act as ridges. Rivers: Canal network feeding three town mounds. Coasts: Southern marsh fringe toward the Gulf, not open ocean.
- **Primary objectives:** Keep Sargon alive.; Reduce all three Sumerian town centers.
- **Secondary objectives:** Do not lose more than eight Civilians.; Build a second War Camp before attacking the third town.
- **Enemy AI:** coalition_turtle (hard). Each town defends its own walls until one falls. After the first loss, surviving towns pool archers. Raid Akkadian farms if the player overcommits to one siege.

Sargon's inscriptions boast that he fought thirty-four battles and washed his weapons in the Lower Sea. The number is royal rhetoric, but the campaigning was real. After Lugal-zage-si fell, Ur, Lagash, Umma, and the other Sumerian cities still had walls, gods, and reasons to resist a northern overlord. Akkad could not rule the south by a single victory at Uruk. It had to take the city belt town by town, seize canal junctions, and make rebellion more expensive than tribute. You command that grinding Smelt Age conquest. Three walled towns stand in a triangle of dikes and tells. Each can be stormed alone, but once one falls the others will combine archers and spearmen against your camps. Keep Sargon in the field, keep the farms working, and do not let a long siege empty the levy. When the last mound is taken, the southern cities have been beaten into an empire, whether or not any scribe counted exactly thirty-four fights.

*Historical note:* The 'thirty-four battles' claim comes from Sargon's later royal inscriptions. Individual engagements against Ur, Lagash, and Umma are not reconstructable in detail. The mission represents the documented pattern of repeated Sumerian resistance after the defeat of Lugal-zage-si.

#### To the Upper Sea

- **Id:** `hc_two_crowns_5`
- **Date:** c. 2325 BC
- **Location:** Middle Euphrates road toward the Mediterranean approaches
- **Ages:** 3
- **Playable civ:** `hciv_akkad` (closest `civ_solari`)
- **Hero:** `hero_sargon_campaign` / skirmish `hero_a3`
- **Map:** large / desert_oases. Akkadian camp on the eastern river. Highland tribes hold the western oasis and the cedar road.
- **Terrain:** River corridor through dry steppe; oasis groves and a cedar-scented highland at the western edge. Rivers: Euphrates runs east-west across the map with two fords. Coasts: Western map edge represents the approach to the Upper Sea, with a small coastal inlet.
- **Primary objectives:** Keep Sargon alive.; Escort the host to the western coastal inlet.; Destroy the highland Home Base guarding the cedar road.
- **Secondary objectives:** Secure both river fords.; Keep both River Galleys afloat.
- **Enemy AI:** hit_and_run (hard). Avoid pitched battle until the player is strung out on the river road. Focus scout riders on Civilians and isolated archers. Defend the highland camp with bowmen on the rise.

Sargon's inscriptions claim he marched to the Cedar Forest and the Silver Mountains and washed his weapons in the Upper Sea, the Mediterranean. Later kings repeated the boast because reaching the western sea meant Akkad was no longer only a Mesopotamian power. The road ran up the Euphrates through Mari and the dry country beyond, where local chiefs, highland fighters, and long supply lines mattered as much as any single clash. You take that western road in the Smelt Age. The host must keep the river, hold the fords, and survive steppe raids that strike at Civilians rather than at formed axemen. Galleys cover the water flank. Sargon must reach the coastal inlet and break the highland camp that bars the cedar road. This is not a fantasy march to the edge of the world. It is the logistical edge of an early empire: grain, water, copper, and a king who has to be seen at the front when the road gets thin.

*Historical note:* Sargon's western campaigns are known from royal inscriptions and later literary tradition, including the Sargon Geography. The Mediterranean claim is ideological as well as military. The mission follows the Euphrates corridor that any such expedition had to use.


### The Son of Ammon

- **Id:** `hc_alexander`
- **Ages:** 4
- **Playable side:** Macedon
- **Summary:** Alexander the Great's Alloy Age campaigns: Thebes, Granicus, Issus, Tyre, Gaugamela, and the Hydaspes.

#### Thebes Must Fall

- **Id:** `hc_alexander_1`
- **Date:** 335 BC
- **Location:** Thebes, Boeotia, Greece
- **Ages:** 4
- **Playable civ:** `hciv_macedon` (closest `civ_solari`)
- **Hero:** `hero_alexander_campaign` / skirmish `hero_a4`
- **Map:** small / highlands. Macedonian camp south of the city. Theban walls and the Cadmea dominate the north.
- **Terrain:** Boeotian plain rising to the Cadmea citadel; olive groves and stone walls. Rivers: Small streams, no major river. Coasts: None.
- **Primary objectives:** Keep Alexander alive.; Breach the Theban wall.; Destroy the Cadmea Home Base.
- **Secondary objectives:** Destroy both Watchtowers.; Lose fewer than six Hypaspists.
- **Enemy AI:** citadel_defense (normal). Hold walls with phalanx and bows. Sally only after a breach. Focus fire on siege engines.

When Philip II was murdered in 336 BC, the Greek cities tested his son at once. Thebes revolted, killed the Macedonian garrison on the Cadmea, and called on the rest of Greece to rise. Alexander marched south faster than the rebels expected. In 335 BC he stormed Thebes. The city was destroyed, the population enslaved, and the lesson was unmistakable: the League of Corinth would not be renegotiated by street fighting. Other Greek states took note and stayed quiet while the king prepared to cross into Asia. You command the Macedonian assault in the Alloy Age. Hypaspists, composite bows, Companion cavalry, and a torsion engine must break a walled city that still believes Thebes can stand as it did against Sparta. Alexander fights in person; if he falls, the army that has not yet crossed the Hellespont falls with him. Take the Cadmea, and Greece is quiet enough for the Persian war. Fail, and the Asian campaign never leaves the harbor.

*Historical note:* Thebes was destroyed in 335 BC after its revolt. Alexander spared the house of the poet Pindar and sold most of the surviving population into slavery. The destruction was a deliberate warning to the other Greek cities.

#### The Granicus

- **Id:** `hc_alexander_2`
- **Date:** May 334 BC
- **Location:** Granicus River, northwestern Asia Minor
- **Ages:** 4
- **Playable civ:** `hciv_macedon` (closest `civ_solari`)
- **Hero:** `hero_alexander_campaign` / skirmish `hero_a4`
- **Map:** medium / river_valley. Macedonians enter from the west. Persian cavalry and Greek mercenaries hold the eastern bank.
- **Terrain:** Steep river banks, open ground beyond, scattered farmsteads. Rivers: Granicus runs across the map with a difficult ford. Coasts: None.
- **Primary objectives:** Keep Alexander alive.; Force the Granicus crossing.; Rout the Persian field army.
- **Secondary objectives:** Destroy the Greek mercenary phalanx.; Keep at least four Companion cavalry alive.
- **Enemy AI:** river_defense (normal). Hold the far bank with cavalry. Commit mercenary phalanx after the crossing. Do not pursue across the river unless the Macedonian camp is empty.

In May 334 BC Alexander crossed the Hellespont and met the satraps of Asia Minor at the Granicus. The Persians held the steep eastern bank with cavalry and a reserve of Greek mercenary hoplites. Alexander rejected advice to wait and forced the river. In the melee he was nearly killed; Cleitus saved him from a blow that would have ended the invasion on its first afternoon. The satrapal army broke, the mercenaries were cut down, and the cities of the Aegean coast began to open their gates. You fight that crossing. The ford is narrow, the far bank is high, and Persian horse will hit the first ranks as they climb out of the water. Companions and Hypaspists have to win a disordered fight before the phalanx can form. Keep Alexander alive in the press. Once the eastern camp falls, Asia Minor is open. If the king dies in the Granicus, there is no Issus, no Gaugamela, and no march to the Hydaspes.

*Historical note:* The Battle of the Granicus was fought in May 334 BC. Arrian and Plutarch both record that Alexander was saved by Cleitus. The Persian commanders included Memnon of Rhodes, who had advised a scorched-earth strategy that the satraps rejected.

#### Issus

- **Id:** `hc_alexander_3`
- **Date:** November 333 BC
- **Location:** Issus, Gulf of Alexandretta, Cilicia
- **Ages:** 4
- **Playable civ:** `hciv_macedon` (closest `civ_solari`)
- **Hero:** `hero_alexander_campaign` / skirmish `hero_a4`
- **Map:** medium / inland_sea. Macedonians deploy south of the river. Darius holds the northern bank with a huge mixed host.
- **Terrain:** Narrow coastal plain between mountains and sea; river Pinarus across the field. Rivers: Pinarus River with a fordable mouth near the shore. Coasts: Mediterranean coast along the western edge.
- **Primary objectives:** Keep Alexander alive.; Break Darius's line on the Pinarus.; Force Darius to flee the field.
- **Secondary objectives:** Protect the coastal flank.; Capture the Persian camp stores: +300 gold.
- **Enemy AI:** mass_army (hard). Use numbers to overlap the Macedonian left. Horse archers harass the coastal flank. If Darius flees, remaining units defend the camp without coordinating.

In November 333 BC Darius III finally met Alexander in person at Issus, on a narrow coastal plain where Persian numbers could not fully deploy. The Pinarus River crossed the field. Alexander refused the wings, drove at Darius's position, and broke the royal center. Darius fled, leaving his camp, his treasure, and his family in Macedonian hands. The victory did not end the war, but it shattered the myth that the Great King could not be beaten in open battle. You fight on that cramped shore. The sea guards one flank and the hills the other. Persian horse archers will try the coastal road; Immortals and Greek mercenaries will hold the river. Alexander must lead the decisive attack and survive it. When Darius's camp falls and the king is driven from the field, the road to Phoenicia and Egypt opens. If the Macedonian line breaks on the Pinarus, the invasion becomes a trapped army with the sea at its back.

*Historical note:* Issus was fought in November 333 BC. Darius fled the field. Alexander captured Darius's family and treated them with calculated courtesy. The narrow ground prevented Persia from using its full numerical advantage.

#### The Siege of Tyre

- **Id:** `hc_alexander_4`
- **Date:** January-July 332 BC
- **Location:** Tyre, Phoenicia
- **Ages:** 4
- **Playable civ:** `hciv_macedon` (closest `civ_solari`)
- **Hero:** `hero_alexander_campaign` / skirmish `hero_a4`
- **Map:** medium / archipelago. Macedonian camp on the mainland. Tyre sits offshore behind walls and ships.
- **Terrain:** Mainland shore and a fortified island city; mole under construction across the strait. Rivers: None. Coasts: Mediterranean around the island; two harbors.
- **Primary objectives:** Keep Alexander alive.; Win naval control of the strait.; Take the island citadel.
- **Secondary objectives:** Build the mole: construct a Supply Outpost on the island approach.; Destroy all enemy triremes.
- **Enemy AI:** island_fortress (hard). Use triremes to raid the mole workers. Keep bowmen on the walls. Never abandon the citadel.

After Issus, Alexander needed the Phoenician ports so Persia could not use them against Greece. Tyre refused entry. The city stood on an island, rich, walled, and confident in its fleet. From January to July 332 BC Alexander built a mole from the mainland, fought fire ships, gathered a new navy from Sidon and Cyprus, and finally stormed the walls. Tyre fell after seven months. The siege showed that Alexander would spend time and lives rather than leave a hostile harbor behind him. You command that siege. Civilians must finish the mole while triremes contest the strait. Catapults and Hypaspists wait for a landing. Alexander has to survive the naval and wall fighting; a king who dies on a mole does not take Egypt. When the citadel falls, the eastern Mediterranean is Macedonian water. If the fleet is lost, Tyre remains a Persian door into the Aegean.

*Historical note:* The siege of Tyre lasted from January to July 332 BC. Alexander built a mole to the island city and assembled a fleet from other Phoenician and Cypriot cities. Tyre was stormed and sacked.

#### Gaugamela

- **Id:** `hc_alexander_5`
- **Date:** 1 October 331 BC
- **Location:** Gaugamela, near modern Mosul, northern Mesopotamia
- **Ages:** 4
- **Playable civ:** `hciv_macedon` (closest `civ_solari`)
- **Hero:** `hero_alexander_campaign` / skirmish `hero_a4`
- **Map:** large / great_plains. Macedonians enter from the south. Persian host occupies the northern plain with wide flanks.
- **Terrain:** Open prepared plain; Darius leveled the ground for chariots. Rivers: No major river on the battlefield; wells at the camps. Coasts: None.
- **Primary objectives:** Keep Alexander alive.; Punch through to Darius.; Rout the Persian host.
- **Secondary objectives:** Destroy the scythed chariots.; Hold the left wing under Parmenion's sector for eight minutes.
- **Enemy AI:** envelopment (hard). Try to overlap both Macedonian flanks. Send chariots at the phalanx first. If Darius flees, fight as separate wings.

On 1 October 331 BC Darius met Alexander at Gaugamela with the largest army he could gather. He had chosen and leveled the ground so chariots and cavalry could work. Alexander refused a night attack, formed an oblique line, and drove a Companion wedge toward the Great King while Parmenion held the hard-pressed left. Darius fled again. Babylon, Susa, and Persepolis soon opened their treasuries. Gaugamela, not Issus, broke Achaemenid power in the field. You fight on that open plain. Persian horse will try to swallow the flanks; chariots will test the phalanx; the king must still find Darius in the dust. Keep Alexander alive and keep the left from collapsing. When the Persian camp falls, the empire of Cyrus is a set of cities waiting to be taken. If the wedge fails, the Macedonians are a small army far from the sea with no second chance.

*Historical note:* Gaugamela was fought on 1 October 331 BC. Darius fled toward Ecbatana. Alexander entered Babylon shortly afterward. Ancient sources disagree on exact numbers, but all agree Persia had a substantial numerical advantage.

#### The Hydaspes

- **Id:** `hc_alexander_6`
- **Date:** May 326 BC
- **Location:** Hydaspes River (Jhelum), Punjab
- **Ages:** 4
- **Playable civ:** `hciv_macedon` (closest `civ_solari`)
- **Hero:** `hero_alexander_campaign` / skirmish `hero_a4`
- **Map:** large / river_valley. Macedonian camp on the west bank. Porus holds the east bank with infantry and war elephants represented as heavy carts.
- **Terrain:** Monsoon river, wooded banks, muddy floodplain. Rivers: Hydaspes in flood, with a night-crossing ford upstream. Coasts: None.
- **Primary objectives:** Keep Alexander alive.; Cross the Hydaspes.; Defeat Porus's army.
- **Secondary objectives:** Use the upstream ford.; Capture Porus's camp.
- **Enemy AI:** river_and_elephants (hard). Guard the main ford heavily. React to an upstream landing after a delay. Use heavy carts as elephant stand-ins against cavalry.

In May 326 BC Alexander faced King Porus on the flooded Hydaspes, the modern Jhelum. Porus held the far bank with infantry, cavalry, and war elephants. Alexander feinted along the river, then crossed upstream in a storm and fought a hard battle on muddy ground. Macedonian cavalry and the phalanx eventually broke the Indian line. Porus was captured, and Alexander restored him as a client king. The victory was real, but the army had reached its limit: at the Hyphasis the soldiers refused to march farther east. You fight the Hydaspes crossing. A frontal ford is a killing ground; the upstream passage is the historical path. Elephants are represented by heavy carts that smash disordered cavalry. Keep Alexander alive in the mud. Defeat Porus, and the campaign ends as history ended it: a brilliant battle, then a forced turning back. Lose the king on the Jhelum, and the army never even reaches the Hyphasis mutiny.

*Historical note:* The Battle of the Hydaspes was fought in May 326 BC. Alexander defeated and captured Porus, then reinstated him. The Macedonian army later refused to advance beyond the Hyphasis (Beas) River.


### The Eagles of the Republic

- **Id:** `hc_caesar`
- **Ages:** 5
- **Playable side:** Rome under Julius Caesar
- **Summary:** Caesar's Banner Age campaigns from the Helvetii to Thapsus.

#### The Helvetii Crossing

- **Id:** `hc_caesar_1`
- **Date:** 58 BC
- **Location:** Geneva, the Rhone, and the country of the Aedui
- **Ages:** 5
- **Playable civ:** `hciv_rome` (closest `civ_redmarch`)
- **Hero:** `hero_caesar_campaign` / skirmish `hero_a5`
- **Map:** medium / river_valley. Roman camp near Geneva. Helvetian wagon-host moves west toward the Aedui.
- **Terrain:** Alpine foothills opening into Gallic farmland. Rivers: Rhone and Saone with guarded crossings. Coasts: None.
- **Primary objectives:** Keep Caesar alive.; Stop the Helvetian host from leaving the map west.; Destroy the Helvetian camp.
- **Secondary objectives:** Fortify the Rhone crossing.; Protect Aedui supply: keep the granary standing.
- **Enemy AI:** migrating_host (normal). Escort civilians west. Fight only to open the road. Raid Roman farms if blocked.

In 58 BC the Helvetii burned their own towns and marched west, seeking new land beyond the Roman province. Caesar, newly governing Gaul, blocked the Rhone at Geneva, raised extra legions, and followed the migrants into the country of the Aedui. The campaign was as much about grain and allies as about battle. If the Helvetii settled in strength among Rome's friends, the province would be flanked and Caesar's command would look weak in the Senate. You command the Roman response in the Banner Age. Legionaries, bows, and a small cavalry wing must hold the river, keep the Aeduan granary standing, and break the migrant camp before too many wagons escape west. Caesar has to survive; his Commentaries later made this war famous, but in 58 BC he was a politician whose army was the only argument that mattered. Stop the Helvetii, and Gaul remains a theater Rome can enter on its own terms.

*Historical note:* Caesar's Gallic War opens with the Helvetian migration of 58 BC. He defeated them and forced the survivors to return to their homeland. The Aedui were Roman allies whose grain and politics shaped the campaign.

#### Against the Nervii

- **Id:** `hc_caesar_2`
- **Date:** 57 BC
- **Location:** River Sabis (Sambre), Belgic Gaul
- **Ages:** 5
- **Playable civ:** `hciv_rome` (closest `civ_redmarch`)
- **Hero:** `hero_caesar_campaign` / skirmish `hero_a5`
- **Map:** medium / deep_timberlands. Romans fortify a hill camp. Nervii hide in the woods across the river.
- **Terrain:** Wooded ridges above a river; hidden approaches. Rivers: Sabis with a ford below the Roman camp hill. Coasts: None.
- **Primary objectives:** Keep Caesar alive.; Survive the Nervian ambush.; Destroy the Nervian camp.
- **Secondary objectives:** Finish the camp wall before the attack.; Rally the disordered legionaries.
- **Enemy AI:** ambush (hard). Attack before Roman formations settle. Push into the camp rather than skirmish. Withdraw only if the camp holds and reserves arrive.

In 57 BC Caesar marched against the Belgae. At the Sabis, the Nervii waited in the woods while the Romans began to fortify a hill camp. The attack came before the legions were fully formed. Caesar later wrote that he took a shield from a soldier in the rear and went forward into the first line. The fight was close enough that the Roman camp itself was threatened. Discipline, the arrival of the rear legions, and Nervian exhaustion decided the day. You fight that ambush. The woods hide the enemy until the wall is unfinished. Legionaries start scattered. Caesar must go to the point of crisis and stay alive. If the camp holds, the Nervii can be driven back and their base taken. If the camp falls, the Belgic campaign becomes a disaster on a river far from the province. This is not a set-piece parade. It is the battle Caesar himself described as nearly lost.

*Historical note:* The Battle of the Sabis was fought in 57 BC. Caesar's Commentaries describe a sudden Nervian attack on an unfinished camp and his personal intervention in the line. The Nervii were nearly destroyed as a fighting people.

#### Alesia

- **Id:** `hc_caesar_3`
- **Date:** September 52 BC
- **Location:** Alesia, land of the Mandubii, central Gaul
- **Ages:** 5
- **Playable civ:** `hciv_rome` (closest `civ_redmarch`)
- **Hero:** `hero_caesar_campaign` / skirmish `hero_a5`
- **Map:** large / highlands. Vercingetorix holds Alesia in the center. Romans build inner and outer lines. Gallic relief arrives from the west.
- **Terrain:** Hill town ringed by Roman siege works; outer relief army approaches. Rivers: Two streams in the valleys below the oppidum. Coasts: None.
- **Primary objectives:** Keep Caesar alive.; Hold Alesia under siege.; Defeat the Gallic relief army.
- **Secondary objectives:** Complete inner and outer wall circuits.; Prevent Vercingetorix from breaking out.
- **Enemy AI:** double_front (hard). Garrison sallies when relief arrives. Relief army probes the weakest outer wall. Avoid a single massed attack until both fronts are ready.

In 52 BC Vercingetorix concentrated Gallic resistance at Alesia. Caesar did not simply storm the hill town. He built an inner line to starve the garrison and an outer line to face the relief army that all Gaul was sending. When that relief host arrived, the Romans fought on two fronts at once. Vercingetorix sallied, the outer camps were pressed, and Caesar again moved to the threatened sector in person. The relief army broke. Vercingetorix surrendered. Alesia ended the great Gallic revolt and left Caesar master of Gaul, which also made civil war with Pompey more likely. You command the double siege. Civilians must raise both circuits. Legionaries have to hold the inner line and the outer camps when the relief host appears. Keep Caesar alive. If either front collapses, Alesia becomes a Roman disaster instead of the victory that closed the Gallic War.

*Historical note:* The siege of Alesia took place in September 52 BC. Caesar's circumvallation and contravallation are described in the Commentaries. Vercingetorix surrendered after the relief army failed and was later executed in Rome.

#### The Rubicon

- **Id:** `hc_caesar_4`
- **Date:** 10-11 January 49 BC
- **Location:** Rubicon River and the road to Ariminum, northern Italy
- **Ages:** 5
- **Playable civ:** `hciv_rome` (closest `civ_redmarch`)
- **Hero:** `hero_caesar_campaign` / skirmish `hero_a5`
- **Map:** small / river_valley. Caesar's camp north of the river. Senatorial garrisons hold Ariminum and the road south.
- **Terrain:** Italian farmland and a small river marking the provincial boundary. Rivers: Rubicon, shallow and fordable. Coasts: Adriatic edge to the east.
- **Primary objectives:** Keep Caesar alive.; Cross the Rubicon.; Take Ariminum.
- **Secondary objectives:** Do not sack civilian dwellings.; Reach the town before reinforcements arrive.
- **Enemy AI:** garrison (normal). Hold the town. Delay at the river. Fall back if reinforcements are late.

In January 49 BC the Senate ordered Caesar to give up his army. Instead he brought the Thirteenth Legion to the Rubicon, the legal boundary of his province. Crossing it with troops was an act of war against the Republic. Ancient writers later made the moment theatrical; the military fact was simpler and colder. Caesar moved fast, took Ariminum, and forced Pompey and many senators to abandon Italy. The civil war had begun because neither side would trust the other with a disarmed rival. You command that first march. The river is small. The political line is not. Once Caesar crosses, every garrison south of the Rubicon is an enemy. Take Ariminum before reinforcements arrive, and keep the king of this army alive. Spare civilian dwellings if you can; Caesar wanted Italy opened, not burned. If the town holds until the southern column arrives, the gamble of the Rubicon fails on the first road.

*Historical note:* Caesar crossed the Rubicon on 10-11 January 49 BC and occupied Ariminum. Pompey and the consuls left Rome soon afterward. The crossing marked the start of the civil war.

#### Pharsalus

- **Id:** `hc_caesar_5`
- **Date:** 9 August 48 BC
- **Location:** Pharsalus, Thessaly, Greece
- **Ages:** 5
- **Playable civ:** `hciv_rome` (closest `civ_redmarch`)
- **Hero:** `hero_caesar_campaign` / skirmish `hero_a5`
- **Map:** medium / great_plains. Caesar deploys opposite Pompey's larger army. Pompey's cavalry masses on the open flank.
- **Terrain:** Open Thessalian plain with a stream on one flank. Rivers: Enipeus stream protecting Pompey's left. Coasts: None.
- **Primary objectives:** Keep Caesar alive.; Break Pompey's cavalry flank.; Rout the senatorial army.
- **Secondary objectives:** Hold the fourth line in reserve until the cavalry clash.; Capture Pompey's camp.
- **Enemy AI:** cavalry_flank (hard). Mass cavalry on the open flank. Infantry holds until cavalry wins. If cavalry fails, retreat toward camp.

On 9 August 48 BC Caesar and Pompey met at Pharsalus in Thessaly. Pompey had more men and a strong cavalry wing. Caesar, short of horse, hid a fourth line of cohorts to meet the expected flank attack. When Pompey's cavalry drove off Caesar's horse, those cohorts struck the riders in the face and broke them. The senatorial infantry then gave way. Pompey fled to Egypt, where he was murdered. Pharsalus did not end the civil war, but it destroyed the main republican army in the east and made Caesar the dominant Roman in the Mediterranean. You fight that battle. The enemy will try to win on the open flank. Keep a reserve, keep Caesar alive, and turn the cavalry clash into a collapse of the whole line. Take Pompey's camp, and the road to Alexandria is open. Lose the flank, and the larger army simply rolls the Caesarians off the plain.

*Historical note:* Pharsalus was fought on 9 August 48 BC. Caesar's fourth line defeated Pompey's cavalry. Pompey escaped to Egypt and was killed on arrival. Remaining republican forces continued the war in Africa and Spain.

#### Thapsus

- **Id:** `hc_caesar_6`
- **Date:** 6 April 46 BC
- **Location:** Thapsus, Africa Proconsularis
- **Ages:** 5
- **Playable civ:** `hciv_rome` (closest `civ_redmarch`)
- **Hero:** `hero_caesar_campaign` / skirmish `hero_a5`
- **Map:** medium / desert_oases. Caesar besieges Thapsus. Scipio and Juba hold a relief camp inland.
- **Terrain:** Coastal African plain, lagoon, and a fortified town. Rivers: None. Coasts: Mediterranean and a lagoon restricting the battlefield.
- **Primary objectives:** Keep Caesar alive.; Defeat the relief army of Scipio.; Take Thapsus.
- **Secondary objectives:** Keep the fleet covering the lagoon.; Prevent Numidian horse from raiding the siege camp.
- **Enemy AI:** relief_and_raid (hard). Numidian horse raids. Relief infantry attacks the siege lines. Garrison sallies when the relief army commits.

After Pharsalus the republican cause regrouped in Africa with Metellus Scipio and King Juba of Numidia. In 46 BC Caesar landed, endured a hard supply war, and brought the enemy to battle at Thapsus on 6 April. The fighting became a rout. Cato later killed himself at Utica rather than accept Caesar's pardon. Thapsus broke organized republican resistance in Africa, though the war would continue in Spain until Munda. You command the African campaign's decisive day. The lagoon and the sea squeeze the field. Numidian horse will raid the siege camp while Scipio's infantry tries to relieve the town. Keep Caesar alive, keep the fleet on the water, and take both the relief camp and Thapsus. Victory here does not make Caesar immortal; it does make him master of the African granaries that Rome itself depends on.

*Historical note:* Thapsus was fought on 6 April 46 BC. Caesar defeated Scipio and Juba. Cato the Younger died at Utica shortly afterward. The last major republican stand came at Munda in 45 BC.


### Cross and Crown

- **Id:** `hc_cross_crown`
- **Ages:** 6
- **Playable side:** Richard I of England and the Third Crusade
- **Summary:** Bastion Age campaigns of Richard I: Messina, Cyprus, Acre, Arsuf, and Jaffa.

#### Messina

- **Id:** `hc_cross_crown_1`
- **Date:** 4 October 1190
- **Location:** Messina, Sicily
- **Ages:** 6
- **Playable civ:** `hciv_crusader` (closest `civ_bastion`)
- **Hero:** `hero_richard_i_campaign` / skirmish `hero_a6`
- **Map:** medium / inland_sea. Richard's host camps by the harbor. Tancred's garrison holds Messina.
- **Terrain:** Harbor city, steep streets, and a crusader camp outside the walls. Rivers: None. Coasts: Strait of Messina.
- **Primary objectives:** Keep Richard I alive.; Force the harbor streets.; Take Messina.
- **Secondary objectives:** Keep the crusader ships in the harbor.; Destroy the gate watchtowers before the assault.
- **Enemy AI:** urban_defense (hard). Hold the walls and streets. Shoot from towers. Counterattack if the crusader camp is left thin.

In September 1190 Richard I of England reached Messina on the way to the Third Crusade. His sister Joanna, widow of King William II of Sicily, was held by Tancred, who had seized the island throne, and her dower remained unpaid. Friction between the crusaders and the townsmen turned into street fighting. On 4 October 1190 Richard stormed Messina. Tancred later settled: Joanna was released, a money payment replaced the disputed inheritance, and the host wintered in Sicily until the spring crossing. Richard fought as a king in the streets and at the gates, not as a distant patron. The quarrel with Philip II of France also sharpened here, but the military fact is the taking of the city. You fight that day in the Bastion Age. Keep Richard alive, force the harbor streets, and take Messina. If the crusader camp is driven into the sea, the Third Crusade stalls before it reaches the Levant. If Messina falls, the host has a winter base and a fleet road toward Cyprus and Acre.

*Historical note:* Richard took Messina on 4 October 1190. Tancred of Lecce then released Joanna and paid compensation. The crusade wintered in Sicily and sailed for the Levant in spring 1191.

#### Limassol and Cyprus

- **Id:** `hc_cross_crown_2`
- **Date:** May 1191
- **Location:** Limassol and the island of Cyprus
- **Ages:** 6
- **Playable civ:** `hciv_crusader` (closest `civ_bastion`)
- **Hero:** `hero_richard_i_campaign` / skirmish `hero_a6`
- **Map:** medium / large_islands. Richard lands at Limassol. Isaac Komnenos holds the town and the inland road.
- **Terrain:** Beach landing, coastal town, and inland hills. Rivers: None. Coasts: Southern coast of Cyprus.
- **Primary objectives:** Keep Richard I alive.; Secure the Limassol beach.; Defeat Isaac Komnenos and take Cyprus.
- **Secondary objectives:** Protect the landing ships.; Take the inland fort before Isaac can regroup.
- **Enemy AI:** coastal_defense (hard). Contest the beach. Fall back to the town walls. Raid the landing camp with horse if the shore is held.

In spring 1191 a storm scattered Richard's fleet on the crossing from Sicily. Ships wrecked on Cyprus, and Isaac Komnenos, the island's self-proclaimed emperor, seized survivors and goods. Joanna and Richard's betrothed, Berengaria of Navarre, were aboard a ship that Isaac tried to hold off Limassol. Richard landed, demanded restitution, and when Isaac refused, took Limassol and then hunted Isaac across the island. Cyprus fell in May 1191. Richard married Berengaria at Limassol and took a supply base that crusader shipping would use for generations. You fight the landing and the conquest. Keep Richard alive, secure the beach, and break Isaac's field force before it can reform in the hills. If the landing fails, the crusade loses its royal passengers and its safest harbor on the road to Acre. If Cyprus falls, the fleet can reinforce Acre, which is still under siege and waiting for the English king.

*Historical note:* Richard landed at Limassol in May 1191 after Isaac Komnenos seized wrecked crusaders and threatened the ships carrying Joanna and Berengaria. Cyprus was conquered that month. Richard married Berengaria at Limassol on 12 May 1191 and reached Acre in June.

#### Acre

- **Id:** `hc_cross_crown_3`
- **Date:** 1189-12 July 1191
- **Location:** Acre, Kingdom of Jerusalem coast
- **Ages:** 6
- **Playable civ:** `hciv_crusader` (closest `civ_bastion`)
- **Hero:** `hero_richard_i_campaign` / skirmish `hero_a6`
- **Map:** medium / inland_sea. Acre is already under siege. Richard arrives by sea. Saladin holds the inland hills.
- **Terrain:** Coastal city, crusader siege camps, and Saladin's field army inland. Rivers: Belus stream. Coasts: Mediterranean harbor.
- **Primary objectives:** Keep Richard I alive.; Take Acre.; Hold the siege camps against Saladin.
- **Secondary objectives:** Keep the harbor open.; Destroy Saladin's field camp.
- **Enemy AI:** siege_and_relief (hard). Garrison holds walls. Saladin raids siege engines. Do not throw the field army into a frontal assault on a prepared camp.

Acre had been under crusader siege since 1189, a grinding contest of disease, hunger, and failed assaults. Richard I of England arrived in June 1191 after taking Cyprus. With Philip II of France already present, the siege tightened. On 12 July 1191 Acre surrendered. The victory restored a crusader port and a base for any march inland. It did not restore Jerusalem. Richard was a king who fought in person, inspected engines, and treated the siege as a military problem rather than a sermon. You command the last phase of Acre. Keep the harbor open, keep Richard alive, and take the city while Saladin's field army probes the camps. If the siege lines collapse, the Third Crusade loses its beachhead. If Acre falls, the coast is crusader again, and the road to Arsuf is open.

*Historical note:* Acre surrendered on 12 July 1191. Richard arrived in June after conquering Cyprus. Philip II left for France soon afterward. The later massacre of Acre's garrison prisoners remains a stain on Richard's campaign.

#### Arsuf

- **Id:** `hc_cross_crown_4`
- **Date:** 7 September 1191
- **Location:** Arsuf, coastal plain of Palestine
- **Ages:** 6
- **Playable civ:** `hciv_crusader` (closest `civ_bastion`)
- **Hero:** `hero_richard_i_campaign` / skirmish `hero_a6`
- **Map:** medium / great_plains. Crusader column marches south. Saladin's horse archers strike from inland.
- **Terrain:** Coastal plain with wooded patches; marching column under harassment. Rivers: None. Coasts: Sea on the western flank.
- **Primary objectives:** Keep Richard I alive.; Keep the marching column intact.; Defeat Saladin's field army at Arsuf.
- **Secondary objectives:** Do not charge until the line is ready.; Protect the baggage civilians.
- **Enemy AI:** harass_and_envelop (hard). Horse archers wear down the column. Avoid a standing fight until crusaders disorder. Commit melee troops if the crusader charge stalls.

After Acre, Richard marched south along the coast toward Jaffa. Saladin shadowed the column with horse archers, trying to break its order before a set battle. On 7 September 1191, near Arsuf, the harassment became a general engagement. The Hospitallers charged, Richard committed the rest of the cavalry, and Saladin's army was driven off. Arsuf was a crusader victory, but it was not annihilation. Saladin remained in the field, and Jerusalem stayed out of reach. Richard's skill was keeping a marching army together under missile fire and then striking at the right moment. You command that march. The sea guards one flank. Horse archers will bleed the rear. Keep Richard alive, keep the baggage civilians alive, and do not let the column dissolve. When the field army is beaten, the coast road to Jaffa stays open. If the column breaks, the Third Crusade loses its army between two cities.

*Historical note:* The Battle of Arsuf was fought on 7 September 1191. Richard defeated Saladin's army but did not destroy it. The crusaders continued to Jaffa.

#### Jaffa

- **Id:** `hc_cross_crown_5`
- **Date:** August 1192
- **Location:** Jaffa, Palestinian coast
- **Ages:** 6
- **Playable civ:** `hciv_crusader` (closest `civ_bastion`)
- **Hero:** `hero_richard_i_campaign` / skirmish `hero_a6`
- **Map:** small / inland_sea. Saladin has taken most of Jaffa. Richard returns by sea to relieve the citadel.
- **Terrain:** Coastal town, beach landing, and inland approaches. Rivers: None. Coasts: Mediterranean beach.
- **Primary objectives:** Keep Richard I alive.; Land at Jaffa.; Relieve the citadel and drive Saladin's force off.
- **Secondary objectives:** Hold the beachhead.; Do not lose the dock.
- **Enemy AI:** counter_landing (hard). Hit the landing immediately. Use horse archers on the beach. Withdraw if the citadel and beach both hold.

In July 1192 Saladin struck Jaffa and took most of the town. The citadel still held. Richard, already ill and thinking of home, sailed south and landed with a small force. He fought on the beach, relieved the citadel, and then beat off a dawn counterattack. The Treaty of Jaffa followed on 2 September 1192: crusaders kept the coast from Tyre to Jaffa, and Christian pilgrims could visit Jerusalem, which remained under Muslim rule. Richard never took the Holy City. He did save the coastal kingdom from collapse. You fight the relief of Jaffa. Land, hold the beach, keep Richard alive, and break the force around the citadel. This is the last battle of the campaign because it is the last battle that mattered. Victory means a negotiated coast, not a conquered Jerusalem. Defeat means the Third Crusade ends with its remaining ports falling one by one.

*Historical note:* Richard relieved Jaffa in August 1192. The Treaty of Jaffa was concluded on 2 September 1192. Jerusalem remained under Saladin's control, with access granted to Christian pilgrims.


### The Conqueror's Century

- **Id:** `hc_conqueror`
- **Ages:** 7
- **Playable side:** Ottoman Empire
- **Summary:** Matchlock Age Ottoman campaigns from Constantinople to Otranto.

#### The City

- **Id:** `hc_conqueror_1`
- **Date:** 6 April-29 May 1453
- **Location:** Constantinople
- **Ages:** 7
- **Playable civ:** `hciv_ottoman` (closest `civ_redmarch`)
- **Hero:** `hero_mehmed_ii_campaign` / skirmish `hero_a7`
- **Map:** large / inland_sea. Ottoman camp west of the land walls. Byzantine and Genoese defenders hold the city. A chain closes the Golden Horn.
- **Terrain:** Theodosian land walls, Golden Horn, and Bosphorus shore. Rivers: None. Coasts: Golden Horn and Marmara.
- **Primary objectives:** Keep Mehmed II alive.; Breach the land walls.; Take Constantinople.
- **Secondary objectives:** Move ships into the Golden Horn.; Destroy the enemy dock.
- **Enemy AI:** last_city (hard). Repair walls. Hold the land walls with guns and crossbows. Keep ships behind the chain until the Horn is forced.

On 6 April 1453 Mehmed II opened the siege of Constantinople. The Theodosian walls had stopped armies for a thousand years. Mehmed brought a huge host, a fleet, and bombards cast with the help of the Hungarian engineer Orban. The defenders, Byzantine and Genoese, were few but stubborn. Ottoman ships were dragged overland into the Golden Horn after the chain held. On 29 May the walls were stormed. Constantine XI died in the fighting. The city became the Ottoman capital, and the medieval Roman empire in the east ended. You command the siege in the Matchlock Age. Janissaries, sipahis, bombards, and galleons must break a fortress that still believes stone can outlast powder. Keep Mehmed alive; the sultan was present and drove the assault. Take the city, and a new imperial capital stands on the straits. Fail, and the Ottoman state remains a Balkan power with a Christian fortress in its throat.

*Historical note:* Constantinople fell on 29 May 1453. Mehmed II used large bombards and moved ships into the Golden Horn. Constantine XI Palaiologos died during the final assault.

#### Smederevo

- **Id:** `hc_conqueror_2`
- **Date:** 1459
- **Location:** Smederevo, Serbian Despotate
- **Ages:** 7
- **Playable civ:** `hciv_ottoman` (closest `civ_redmarch`)
- **Hero:** `hero_mehmed_ii_campaign` / skirmish `hero_a7`
- **Map:** medium / river_valley. Ottoman army approaches from the south. Smederevo fortress sits on the Danube.
- **Terrain:** Danube fortress town and river plain. Rivers: Danube along the northern edge. Coasts: None.
- **Primary objectives:** Keep Mehmed II alive.; Reduce Smederevo.; End Serbian independence.
- **Secondary objectives:** Cut river supply.; Avoid a long famine siege.
- **Enemy AI:** fortress (normal). Hold the citadel. Shoot from walls. Surrender only when the fort is nearly broken.

After Constantinople, Mehmed turned to the remaining Balkan principalities. Serbia had survived as a despotate under Hungarian shadow, with Smederevo as its last strong fortress on the Danube. In 1459 the fortress fell to the Ottomans, and the medieval Serbian state ended. The conquest was not a single heroic duel. It was the methodical reduction of a river fortress after the surrounding country had already been worn down. You command that campaign. Janissaries and bombards must isolate Smederevo from Danube supply and break the citadel. Keep Mehmed alive. If the fortress holds, Hungary still has a Balkan ally and a crossing into Ottoman lands. If it falls, the Danube becomes an Ottoman frontier rather than a Serbian one. The mission follows the historical result: Smederevo taken, the despotate extinguished.

*Historical note:* Smederevo fell to the Ottomans in 1459, ending the Serbian Despotate. The fortress had been the last major Serbian stronghold on the Danube.

#### Trebizond

- **Id:** `hc_conqueror_3`
- **Date:** 1461
- **Location:** Trebizond, Black Sea coast
- **Ages:** 7
- **Playable civ:** `hciv_ottoman` (closest `civ_redmarch`)
- **Hero:** `hero_mehmed_ii_campaign` / skirmish `hero_a7`
- **Map:** medium / inland_sea. Ottoman army and fleet approach Trebizond. The last Byzantine successor state holds the city.
- **Terrain:** Black Sea coastal city backed by Pontic mountains. Rivers: Short mountain streams. Coasts: Black Sea.
- **Primary objectives:** Keep Mehmed II alive.; Blockade Trebizond by sea.; Take the city.
- **Secondary objectives:** Destroy the Trapezuntine fleet.; Secure the mountain road.
- **Enemy AI:** coastal_holdout (normal). Use ships to contest the blockade. Hold walls. Fall back to the citadel.

Trebizond was the last Byzantine successor state, a Black Sea empire of trade and mountain hinterland. In 1461 Mehmed II brought army and fleet against it. Emperor David surrendered the city. The fall of Trebizond closed the last political remnant of Byzantium after Constantinople itself had already fallen. The campaign mattered because a hostile port on the Black Sea could still shelter rivals and interrupt Ottoman control of the northern trade routes. You command the reduction of Trebizond. Galleons blockade the harbor while janissaries and bombards work the land walls. Keep Mehmed alive. If the fleet fails, the city can still eat and hope for rescue. If the city falls, the Black Sea coast from the straits to the Pontic shore is Ottoman water. The historical outcome is surrender after isolation, not a legendary last stand.

*Historical note:* Trebizond surrendered to Mehmed II in 1461. Emperor David Megas Komnenos was later executed. The empire of Trebizond had outlived Constantinople by eight years.

#### Negroponte

- **Id:** `hc_conqueror_4`
- **Date:** 1470
- **Location:** Negroponte (Euboea), Venetian Greece
- **Ages:** 7
- **Playable civ:** `hciv_ottoman` (closest `civ_redmarch`)
- **Hero:** `hero_mehmed_ii_campaign` / skirmish `hero_a7`
- **Map:** medium / archipelago. Ottoman army crosses to the island. Venice holds Negroponte with ships and walls.
- **Terrain:** Island city, strait, and Venetian harbor. Rivers: None. Coasts: Aegean around Euboea.
- **Primary objectives:** Keep Mehmed II alive.; Win the strait.; Take Negroponte.
- **Secondary objectives:** Land the army intact.; Destroy Venetian galleons.
- **Enemy AI:** naval_fortress (hard). Contest the strait. Hold the city walls. Raid Ottoman docks if the fleet is idle.

Venice had held Negroponte, the island of Euboea, as a key Aegean station. In 1470 Mehmed II attacked with a large army and fleet. The Venetian relief effort failed to save the city. Negroponte fell, and Venice lost its strongest Greek base. The campaign showed that Ottoman power was now amphibious: Balkan conquest was no longer enough if Venetian ships could still move armies and money through the Aegean. You command the 1470 attack. Land the host, beat the Venetian squadron, and take the city. Keep Mehmed alive. If the strait stays Venetian, the army sits on a hostile shore without supply. If Negroponte falls, the Aegean tilts toward Istanbul. The historical result is Ottoman victory and a Venetian disaster that pushed the republic toward later uneasy peaces.

*Historical note:* Negroponte fell to the Ottomans in 1470. The Venetian captain-general Niccolo da Canal failed to relieve the city and was later disgraced. The loss was a major blow to Venetian power in Greece.

#### Otranto

- **Id:** `hc_conqueror_5`
- **Date:** 1480
- **Location:** Otranto, Apulia, southern Italy
- **Ages:** 7
- **Playable civ:** `hciv_ottoman` (closest `civ_redmarch`)
- **Hero:** `hero_mehmed_ii_campaign` / skirmish `hero_a7`
- **Map:** medium / inland_sea. Ottoman expedition lands at Otranto. Neapolitan forces hold the town and gather inland.
- **Terrain:** Italian coastal town and hinterland. Rivers: None. Coasts: Adriatic.
- **Primary objectives:** Keep Mehmed II alive.; Take Otranto.; Hold the beachhead against the Neapolitan counterattack.
- **Secondary objectives:** Fortify the landing.; Keep the fleet covering the Adriatic.
- **Enemy AI:** coastal_counterattack (hard). Defend the town. Gather a relief army. Attack the beachhead if the fleet is away.

In 1480 an Ottoman expedition under Gedik Ahmed Pasha landed at Otranto in southern Italy and took the town. The sack was savage. For thirteen months an Ottoman garrison held a foothold on the Italian mainland, alarming the Italian states and the papacy. Mehmed II died in 1481, and the Italian expedition was not sustained; Otranto was recovered. The landing still matters. It showed that the Adriatic was no longer a safe Italian lake. You command the 1480 operation. Take Otranto, hold the beachhead, and beat the Neapolitan relief. Keep the sultan's campaign hero alive as the Matchlock Age commander of this war. History records that the foothold was temporary. The mission asks you to win the landing and the first defense, which the Ottomans did, while the historical note records the later recovery of the town after Mehmed's death.

*Historical note:* Otranto was taken by Ottoman forces in August 1480 and held until September 1481. Mehmed II died in May 1481. The Italian foothold was abandoned after his death and a Christian counteroffensive.


### The Corsican

- **Id:** `hc_napoleon`
- **Ages:** 8
- **Playable side:** France, then the Seventh Coalition at Waterloo
- **Summary:** Flintlock Age Napoleonic campaigns. Napoleon is the Age 8 skirmish hero.

#### Toulon

- **Id:** `hc_napoleon_1`
- **Date:** December 1793
- **Location:** Toulon, southern France
- **Ages:** 8
- **Playable civ:** `hciv_france` (closest `civ_solari`)
- **Hero:** `hero_napoleon_campaign` / skirmish `hero_a8`
- **Map:** medium / inland_sea. Republican army besieges Allied-held Toulon. British ships occupy the roadstead.
- **Terrain:** Harbor, heights, and coastal forts. Rivers: None. Coasts: Mediterranean harbor.
- **Primary objectives:** Keep Napoleon alive.; Take the key harbor forts.; Force the Allied fleet to evacuate.
- **Secondary objectives:** Place guns on the heights.; Capture the arsenal.
- **Enemy AI:** harbor_defense (normal). Hold forts. Use ships to bombard shore batteries. Evacuate if the harbor becomes untenable.

In 1793 Toulon revolted against the Convention and admitted a British and Spanish fleet. The young artillery officer Napoleon Bonaparte argued that the key was not a frontal assault on the city but guns on the heights commanding the harbor. In December the forts fell, the Allies evacuated, and the French recovered the arsenal, though much of the fleet was burned. Toulon made Bonaparte's name. It also showed the method he would repeat: find the decisive point, mass guns, and strike before the enemy can rearrange. You fight the recapture of Toulon in the Flintlock Age. Musketeers, grenadiers, and field guns must take the heights and forts while frigates contest the roadstead. Keep Napoleon alive. If the harbor stays Allied, the Republic loses its Mediterranean base. If Toulon falls, a captain of artillery becomes a general, and the Italian campaigns become possible.

*Historical note:* Toulon was recovered by Republican forces in December 1793. Bonaparte was promoted to brigadier general. The Allies burned ships and stores during the evacuation.

#### Lodi

- **Id:** `hc_napoleon_2`
- **Date:** 10 May 1796
- **Location:** Lodi bridge over the Adda, northern Italy
- **Ages:** 8
- **Playable civ:** `hciv_france` (closest `civ_solari`)
- **Hero:** `hero_napoleon_campaign` / skirmish `hero_a8`
- **Map:** small / river_valley. French army west of the Adda. Austrian rear guard holds Lodi and the bridge.
- **Terrain:** Adda river, wooden bridge, and Lombard town. Rivers: Adda. Coasts: None.
- **Primary objectives:** Keep Napoleon alive.; Force the Lodi bridge.; Take the town.
- **Secondary objectives:** Silence the Austrian guns.; Pursue the rear guard.
- **Enemy AI:** rear_guard (normal). Hold the bridge with guns. Delay, then withdraw. Do not seek a decisive battle.

On 10 May 1796 Bonaparte's Army of Italy caught the Austrian rear guard at Lodi. The Adda bridge was covered by guns. French grenadiers stormed across under fire, and the Austrians withdrew. The fight was not the largest of the Italian campaign, but it changed how the army saw its commander. Soldiers began to call him the Little Corporal, and Bonaparte himself later treated Lodi as the moment he sensed he might do great things. You fight that bridge. Muskets and guns must suppress the far bank, grenadiers must cross, and Napoleon must survive the exposed approach. Take Lodi, and the road toward Milan stays open. Fail on the bridge, and the Austrian army escapes in good order to fight another day on ground of its choosing.

*Historical note:* The Battle of Lodi was fought on 10 May 1796. French troops stormed the Adda bridge. Milan fell soon afterward. The engagement became part of the Napoleonic legend out of proportion to its strategic size.

#### The Pyramids

- **Id:** `hc_napoleon_3`
- **Date:** 21 July 1798
- **Location:** Embabeh, near Cairo, Egypt
- **Ages:** 8
- **Playable civ:** `hciv_france` (closest `civ_solari`)
- **Hero:** `hero_napoleon_campaign` / skirmish `hero_a8`
- **Map:** medium / desert_oases. French squares advance toward Mamluk positions near the pyramids and Embabeh.
- **Terrain:** Nile floodplain edge, desert, and village works. Rivers: Nile on the eastern edge. Coasts: None.
- **Primary objectives:** Keep Napoleon alive.; Keep infantry squares intact.; Defeat the Mamluk army and take the camp.
- **Secondary objectives:** Protect the Nile flank.; Do not let cavalry break a square.
- **Enemy AI:** cavalry_shock (normal). Charge formed infantry. Withdraw if squares hold. Defend the village after cavalry fails.

On 21 July 1798 Bonaparte's army met the Mamluk cavalry of Murad Bey near Embabeh, with the pyramids on the horizon. French infantry formed squares and used disciplined musketry and guns against repeated cavalry charges. The Mamluks broke. Cairo fell soon afterward. The battle did not win Egypt. Nelson destroyed the French fleet at the Nile on 1 August, stranding the army. The Pyramids still matter: they showed that a European infantry army could beat the old cavalry elite of Egypt in open battle. You fight that day. Keep squares formed, keep Napoleon alive, and break the Mamluk horse. Take the camp, and Cairo is open. If a square breaks, cavalry will ride through the gaps. The historical note records the later naval disaster; the mission itself is the land battle the French actually won.

*Historical note:* The Battle of the Pyramids was fought on 21 July 1798. French squares defeated Mamluk cavalry. The French fleet was destroyed at the Battle of the Nile on 1 August 1798.

#### Austerlitz

- **Id:** `hc_napoleon_4`
- **Date:** 2 December 1805
- **Location:** Austerlitz, Moravia
- **Ages:** 8
- **Playable civ:** `hciv_france` (closest `civ_solari`)
- **Hero:** `hero_napoleon_campaign` / skirmish `hero_a8`
- **Map:** large / highlands. French army holds a weakened right. Allied army masses to turn that flank. Pratzen is the key high ground.
- **Terrain:** Pratzen Heights, frozen ponds, and rolling fields. Rivers: Goldbach stream. Coasts: None.
- **Primary objectives:** Keep Napoleon alive.; Hold the right long enough to draw the Allies down.; Take the Pratzen Heights and break the Allied center.
- **Secondary objectives:** Keep the Guard in reserve until the center is engaged.; Destroy the Allied artillery on the heights.
- **Enemy AI:** flank_attack (hard). Attack the French right. Leave the heights thinner. Fight hard if the center is struck.

On 2 December 1805 Napoleon met the combined Austrian and Russian armies at Austerlitz. He weakened his right on purpose, inviting the Allies to march off the Pratzen Heights. When they did, French troops seized the center, split the Allied army, and won the battle that broke the Third Coalition. Austria sued for peace at Pressburg. Austerlitz is the masterpiece of Napoleon's battlefield method: deception, timing, and a blow at the decisive point. You fight that day. Hold the right, keep Napoleon alive, and take Pratzen when the Allies thin it. The Guard stays in reserve until the crisis. If the heights remain Allied, the French army is pinned and turned. If Pratzen falls, the Allied host comes apart on the frozen ground below.

*Historical note:* Austerlitz was fought on 2 December 1805. The Allied army was defeated, and the Treaty of Pressburg followed. The battle is widely regarded as Napoleon's greatest tactical victory.

#### Borodino

- **Id:** `hc_napoleon_5`
- **Date:** 7 September 1812
- **Location:** Borodino, west of Moscow
- **Ages:** 8
- **Playable civ:** `hciv_france` (closest `civ_solari`)
- **Hero:** `hero_napoleon_campaign` / skirmish `hero_a8`
- **Map:** large / great_plains. French army attacks Russian redoubts covering the road to Moscow.
- **Terrain:** Russian field works, redoubts, and the Kolocha stream. Rivers: Kolocha. Coasts: None.
- **Primary objectives:** Keep Napoleon alive.; Take the Great Redoubt.; Drive the Russian army off the Moscow road.
- **Secondary objectives:** Do not commit the Guard unless the line breaks.; Keep casualties from emptying the army.
- **Enemy AI:** redoubt_defense (hard). Hold redoubts with guns. Counterattack lost works. Withdraw rather than dissolve if the position is lost.

On 7 September 1812 Napoleon attacked Kutuzov's army at Borodino, the last major battle before Moscow. The fighting was frontal, bloody, and indecisive in the deepest sense. The French took the field and the redoubts. The Russian army was not destroyed. A week later Napoleon entered Moscow, found it burning, and began the retreat that ruined the Grande Armee. Borodino is therefore a tactical French success and a strategic warning. You fight the assault on the redoubts. Keep Napoleon alive, take the Great Redoubt, and drive the Russians off the road. Do not expect a Cannae. The historical note records what followed: Moscow occupied, then abandoned, and the army broken on the winter retreat. The mission asks you to win the battle Napoleon won, without pretending that victory saved the campaign.

*Historical note:* Borodino was fought on 7 September 1812. The French held the field, but the Russian army remained intact. Napoleon entered Moscow on 14 September. The subsequent retreat destroyed most of the Grande Armee.

#### Waterloo

- **Id:** `hc_napoleon_6`
- **Date:** 18 June 1815
- **Location:** Waterloo, south of Brussels
- **Ages:** 8
- **Playable civ:** `hciv_britain` (closest `civ_drakkar`)
- **Hero:** `hero_napoleon_campaign` / skirmish `hero_a8`
- **Map:** medium / highlands. Coalition holds the ridge. French attack from the south. Prussians arrive from the east later.
- **Terrain:** Ridge of Mont-Saint-Jean, farms of Hougoumont and La Haye Sainte, muddy fields. Rivers: None. Coasts: None.
- **Primary objectives:** Hold the ridge.; Keep Hougoumont and La Haye Sainte contested.; Defeat Napoleon's army when the Prussians arrive.
- **Secondary objectives:** Hold until the Prussian arrival trigger.; Do not lose the ridge Home Base.
- **Enemy AI:** frontal_assault (hard). Attack the farms and ridge. Commit the Guard late. Fight on even after Prussians arrive.

On 18 June 1815 Napoleon attacked Wellington's army on the ridge of Mont-Saint-Jean south of Waterloo. The French took heavy losses at Hougoumont and La Haye Sainte. Late in the day the Prussian army of Blucher arrived on Napoleon's right. The Imperial Guard's last attack failed, and the French army broke. Napoleon abdicated again and was exiled to Saint Helena. Waterloo ended the Hundred Days and the Napoleonic wars. You command the Seventh Coalition, because the historical outcome is a Coalition victory. Hold the ridge, keep the farms contested, and survive until the Prussians arrive. Napoleon is present as the enemy campaign hero. If the ridge falls before Blucher comes, the French win a battle history did not give them. If the ridge holds, the war ends as it ended: with the emperor beaten and Europe exhausted.

*Historical note:* Waterloo was fought on 18 June 1815. Wellington held the ridge until Prussian forces arrived. Napoleon abdicated on 22 June and was later exiled to Saint Helena.


### Nations in Arms

- **Id:** `hc_nations`
- **Ages:** 9, 10, 11, 12
- **Playable side:** Union, Ottoman/Turkish forces, United States, Coalition
- **Summary:** Steam, Trench, Blitz, and Jet Age campaigns covering Grant, Mustafa Kemal, Patton, and Schwarzkopf.

#### Fort Donelson

- **Id:** `hc_nations_1`
- **Date:** 12-16 February 1862
- **Location:** Fort Donelson, Cumberland River, Tennessee
- **Ages:** 9
- **Playable civ:** `hciv_union` (closest `civ_solari`)
- **Hero:** `hero_grant_campaign` / skirmish `hero_a9`
- **Map:** medium / river_valley. Union army and gunboats approach Fort Donelson. Confederate garrison holds the river fort.
- **Terrain:** River fort, wooded ridges, and winter roads. Rivers: Cumberland River. Coasts: None.
- **Primary objectives:** Keep Grant alive.; Invest Fort Donelson.; Force unconditional surrender.
- **Secondary objectives:** Use gunboats on the river.; Cut the Nashville road.
- **Enemy AI:** river_fort (normal). Hold the fort. Attempt a breakout if surrounded. Shoot gunboats from the water battery.

In February 1862 Ulysses S. Grant moved against Fort Henry and Fort Donelson, the Confederate forts guarding the Tennessee and Cumberland rivers. Fort Henry fell to gunboats. At Donelson the fighting was harder. A Confederate breakout nearly opened an escape route, then stalled. On 16 February the garrison asked for terms. Grant replied that no terms except unconditional and immediate surrender would be accepted. The fort fell, Nashville was soon abandoned, and Grant became a national name. You fight Donelson in the Steam Age. Riflemen, guns, and ironclads must invest the river fort and stop the breakout. Keep Grant alive. If the garrison escapes, the river campaign stalls. If Donelson surrenders, the upper South's river line is broken and the Union has a commander who will not trade a victory for a negotiation.

*Historical note:* Fort Donelson surrendered on 16 February 1862. Grant's demand for unconditional surrender became his nickname. The victory opened the Cumberland River and led to the fall of Nashville.

#### Vicksburg

- **Id:** `hc_nations_2`
- **Date:** May-4 July 1863
- **Location:** Vicksburg, Mississippi River
- **Ages:** 9
- **Playable civ:** `hciv_union` (closest `civ_solari`)
- **Hero:** `hero_grant_campaign` / skirmish `hero_a9`
- **Map:** large / river_valley. Vicksburg sits on the bluffs. Union army approaches from inland after crossing the river south of the city.
- **Terrain:** Bluffs above the Mississippi, ravines, and siege lines. Rivers: Mississippi River. Coasts: None.
- **Primary objectives:** Keep Grant alive.; Invest Vicksburg.; Force the city's surrender.
- **Secondary objectives:** Cut the Jackson road.; Keep the river fleet supplied.
- **Enemy AI:** siege_city (hard). Hold the bluffs. Sally against siege guns. Attempt to keep a supply road open.

Vicksburg was the Confederate fortress that kept the Mississippi divided. In the spring of 1863 Grant marched inland, won a string of battles, and invested the city. The siege lasted until 4 July 1863, when Pemberton surrendered. The river was open to Union traffic, the Confederacy was split, and Grant's reputation was sealed. The campaign was a masterpiece of maneuver followed by a grinding siege. You fight the investment and fall of Vicksburg. Riflemen, guns, and river ironclads must cut the roads, hold the lines, and starve or storm the bluffs. Keep Grant alive. If the city holds, the Mississippi remains a Confederate barrier. If Vicksburg falls, the Union has split the South along its great river, the same week Gettysburg ends in the east.

*Historical note:* Vicksburg surrendered on 4 July 1863 after a siege that began in May. The fall of the city gave the Union control of the Mississippi River. Port Hudson surrendered soon afterward.

#### Chunuk Bair

- **Id:** `hc_nations_3`
- **Date:** August 1915
- **Location:** Gallipoli peninsula, Chunuk Bair and Anafarta ridges
- **Ages:** 10
- **Playable civ:** `hciv_ottoman_republic` (closest `civ_bastion`)
- **Hero:** `hero_kemal_campaign` / skirmish `hero_a10`
- **Map:** medium / highlands. ANZAC and British forces push inland. Ottoman defenders hold the high ridges.
- **Terrain:** Steep ridges, gullies, and a narrow beachhead. Rivers: None. Coasts: Aegean landing beaches.
- **Primary objectives:** Keep Mustafa Kemal alive.; Hold Chunuk Bair.; Throw the landing force back from the ridge.
- **Secondary objectives:** Keep machine guns supplied.; Prevent a breakthrough to the straits road.
- **Enemy AI:** amphibious_assault (hard). Push uphill from the beaches. Use numbers on a narrow front. Withdraw if the ridge holds.

In August 1915 Allied forces tried to break the Gallipoli stalemate with landings at Suvla and attacks toward the Sari Bair ridge. At Chunuk Bair, Ottoman units under Mustafa Kemal counterattacked and held the high ground. Kemal's reported order, that he was not ordering his men to attack but to die, belongs to the memory of that fight. The ridge stayed Ottoman. The Allied campaign eventually ended in evacuation. Gallipoli made Kemal a national figure and showed that a landing force without the heights could not open the straits. You defend Chunuk Bair in the Trench Age. Riflemen and machine guns must hold the ridge against uphill assaults from the beachhead. Keep Kemal alive. If the ridge falls, the road toward the straits is open. If it holds, the Allied army remains pinned to a hostile shore.

*Historical note:* Fighting for Chunuk Bair peaked in August 1915. Mustafa Kemal commanded Ottoman forces in the sector and helped stop the Allied advance. The Gallipoli campaign ended with Allied evacuation in January 1916.

#### Sakarya

- **Id:** `hc_nations_4`
- **Date:** 23 August-13 September 1921
- **Location:** Sakarya River, west of Ankara
- **Ages:** 10
- **Playable civ:** `hciv_ottoman_republic` (closest `civ_bastion`)
- **Hero:** `hero_kemal_campaign` / skirmish `hero_a10`
- **Map:** large / river_valley. Greek army advances toward Ankara. Turkish national forces hold the Sakarya line.
- **Terrain:** Anatolian plateau, river line, and prepared defenses. Rivers: Sakarya River. Coasts: None.
- **Primary objectives:** Keep Mustafa Kemal alive.; Hold the Sakarya line.; Break the Greek offensive.
- **Secondary objectives:** Keep Ankara's road closed.; Counterattack only after the offensive stalls.
- **Enemy AI:** offensive_culmination (hard). Attack the river line. Commit reserves to breakthrough attempts. Withdraw if the offensive fails.

In the summer of 1921 the Greek army advanced deep into Anatolia toward Ankara. Mustafa Kemal, now leading the Turkish national movement, accepted battle on the Sakarya. From 23 August to 13 September the fighting ran along a long front. The Greek offensive culminated and then receded. Sakarya was the turning point of the Turkish War of Independence. The later Great Offensive of 1922 drove the Greek army from Anatolia, but Sakarya was where the advance on Ankara was stopped. You hold that line. Riflemen, machine guns, and field guns must keep the river and the road to Ankara. Keep Kemal alive. If the line breaks, the national government loses its capital. If the offensive fails, the war turns, and the later victory becomes possible.

*Historical note:* The Battle of the Sakarya was fought from 23 August to 13 September 1921. Turkish forces stopped the Greek advance on Ankara. The Turkish Great Offensive of August 1922 followed the next year.

#### Bastogne

- **Id:** `hc_nations_5`
- **Date:** December 1944
- **Location:** Bastogne, Ardennes, Belgium
- **Ages:** 11
- **Playable civ:** `hciv_usa_ww2` (closest `civ_ferrum`)
- **Hero:** `hero_patton_campaign` / skirmish `hero_a11`
- **Map:** medium / deep_timberlands. Bastogne is surrounded. Patton's Third Army attacks north to relieve the town.
- **Terrain:** Winter forest, road junctions, and a surrounded town. Rivers: None. Coasts: None.
- **Primary objectives:** Keep Patton alive.; Break the ring around Bastogne.; Open a corridor to the town.
- **Secondary objectives:** Keep the surrounded garrison alive.; Destroy the German armor reserve.
- **Enemy AI:** encirclement (hard). Press Bastogne. Block the southern relief road. Commit armor against the relief column.

In December 1944 Germany launched its last western offensive through the Ardennes, hoping to split the Allied armies and seize Antwerp. Bastogne, a Belgian road junction, was surrounded in snow and fog. American airborne and armored troops held the town against repeated attacks. Patton's Third Army turned north in winter weather, a difficult maneuver of logistics as much as combat, and broke the ring on 26 December. The relief did not end the Bulge, but it saved a key junction and showed that the German offensive had lost its timetable. You command the relief in the Blitz Age. Tanks, infantry, bazookas, and dive bombers must open a corridor while the surrounded garrison holds. Keep Patton alive. If Bastogne falls, the German drive gains roads and time. If the corridor opens, the Bulge becomes a costly failure rather than a strategic rupture of the Allied front.

*Historical note:* Bastogne was relieved on 26 December 1944 when elements of Patton's Third Army reached the town. The Battle of the Bulge continued into January 1945.

#### 73 Easting

- **Id:** `hc_nations_6`
- **Date:** 26 February 1991
- **Location:** Iraqi desert west of Kuwait, 73 Easting grid line
- **Ages:** 12
- **Playable civ:** `hciv_coalition_1991` (closest `civ_zephyria`)
- **Hero:** `hero_schwarzkopf_campaign` / skirmish `hero_a12`
- **Map:** large / desert_oases. Coalition armor advances east. Iraqi Republican Guard brigades hold desert positions.
- **Terrain:** Open desert, limited cover, long sight lines. Rivers: None. Coasts: None.
- **Primary objectives:** Keep Schwarzkopf alive.; Destroy the Guard armored brigade.; Open the road into Kuwait.
- **Secondary objectives:** Suppress enemy air defense.; Keep helicopters hunting armor.
- **Enemy AI:** desert_defense (hard). Fight from prepared positions. Use artillery and SAMs. Counterattack if Coalition armor overextends.

Operation Desert Storm's ground war began on 24 February 1991. On 26 February, during the Coalition drive to cut off Iraqi forces in Kuwait, U.S. armored cavalry fought a Republican Guard brigade at the 73 Easting. Thermal sights, training, and combined arms produced a one-sided tank battle. The wider campaign, commanded by General H. Norman Schwarzkopf, liberated Kuwait in a 100-hour ground offensive after a long air campaign. 73 Easting was not the whole war. It was the kind of engagement that showed why the ground offensive moved so fast. You fight that desert battle in the Jet Age. Main battle tanks, attack helicopters, and jets must destroy the Guard brigade and open the road. Keep the campaign hero alive. If the Guard holds, the left hook stalls. If the brigade breaks, Kuwait's occupiers lose their armored shield.

*Historical note:* The Battle of 73 Easting was fought on 26 February 1991. Coalition ground forces liberated Kuwait by 28 February. Schwarzkopf commanded U.S. Central Command and the Coalition theater.


### The Long Tomorrow

- **Id:** `hc_tomorrow`
- **Ages:** 13, 14, 15, 16, 17, 18
- **Playable side:** Coalition and compact forces of the future ages
- **Summary:** Near- and far-future campaigns using plausible geopolitics: semiconductors, Arctic lanes, water, orbital logistics, inner-system trade, and AGI containment.

#### The Strait of Lithography

- **Id:** `hc_tomorrow_1`
- **Date:** March 2041
- **Location:** Taiwan Strait and the approaches to Hsinchu
- **Ages:** 13
- **Playable civ:** `hciv_pacific_2041` (closest `civ_nexus`)
- **Hero:** `hero_voss_campaign` / skirmish `hero_a13`
- **Map:** large / twin_continents. Coalition holds island fabs and ports. A blockade force contests the strait and attempts landings.
- **Terrain:** Island industry, strait waters, and mainland launch sites. Rivers: None. Coasts: Taiwan Strait.
- **Primary objectives:** Keep Colonel Voss alive.; Break the blockade.; Hold the fab district.
- **Secondary objectives:** Keep the carrier afloat.; Destroy enemy radar.
- **Enemy AI:** blockade_and_landing (hard). Close the strait. Strike fabs with missiles. Land if the navy is weakened.

By 2041 the most advanced lithography tools and the fabs that use them remain concentrated on a few islands and allied sites. A crisis begins when a mainland blockade tries to choke those fabs without a declared invasion, betting that markets and allies will blink. The Pacific Defense Coalition treats the blockade as an act of war. Colonel Mei-Lin Voss commands an exo-brigade on the island. Sensor drones, stealth aircraft, and a supercarrier have to reopen the strait while the fab district stays intact. This is not a fantasy of robot armies replacing politics. It is a near-future fight over chips, shipping insurance, and alliance credibility. Keep Voss alive. If the fabs fall or the strait stays closed, the world's computing supply breaks. If the blockade fails, the crisis ends as a costly demonstration that island industry can still be defended.

*Historical note:* This mission is speculative. It extrapolates from present semiconductor geography, Taiwan Strait military planning, and the dependence of advanced manufacturing on a small number of sites. No real 2041 event is claimed.

#### Cable and Ice

- **Id:** `hc_tomorrow_2`
- **Date:** August 2066
- **Location:** Greenland-Iceland-UK gap and Arctic cable landings
- **Ages:** 14
- **Playable civ:** `hciv_arctic_2066` (closest `civ_aether`)
- **Hero:** `hero_okada_campaign` / skirmish `hero_a14`
- **Map:** large / archipelago. Arctic Compact holds island stations. A rival consortium tries to seize cable landings and rare-earth ports.
- **Terrain:** Cold islands, ice-free summer lanes, and cable landing stations. Rivers: None. Coasts: North Atlantic and Arctic approaches.
- **Primary objectives:** Keep Major Okada alive.; Hold the cable landings.; Reopen the summer sea lane.
- **Secondary objectives:** Destroy enemy drone subs.; Keep radar online.
- **Enemy AI:** infrastructure_raid (hard). Hit cable stations. Use subs against cruisers. Avoid a long land campaign if the stations fall.

By 2066 summer ice no longer closes the high Arctic the way it once did. Shipping, rare-earth ports, and undersea cables now share the same cold water. A rival consortium tries to seize cable landings in the Greenland-Iceland gap, not to occupy cities but to hold the world's data and power links hostage. Major Kenji Okada leads neural-linked rangers of the Arctic Compact. Rail platforms, pulse infantry, and railgun cruisers must hold the stations and reopen the lane. The technology is extrapolated from present undersea-cable vulnerability, Arctic shipping, and military interest in brain-computer interfaces. Keep Okada alive. If the landings fall, markets and militaries go half-blind. If they hold, the crisis stays a raid rather than a new map of the north.

*Historical note:* This mission is speculative. It extrapolates from Arctic ice retreat, undersea cable dependence, and great-power interest in northern sea lanes. No real 2066 event is claimed.

#### The Harmattan Grid

- **Id:** `hc_tomorrow_3`
- **Date:** May 2084
- **Location:** Sahel waterworks and a contested megacity corridor
- **Ages:** 15
- **Playable civ:** `hciv_sahel_2084` (closest `civ_nexus`)
- **Hero:** `hero_okoye_campaign` / skirmish `hero_a15`
- **Map:** large / desert_oases. Sahel Compact holds wells and a city grid. Swarm raiders try to seize the waterworks.
- **Terrain:** Dry corridor, aquifer wells, and dense urban edges. Rivers: Seasonal river, mostly dry. Coasts: None.
- **Primary objectives:** Keep Captain Okoye alive.; Hold the aquifer wells.; Break the swarm assault on the city grid.
- **Secondary objectives:** Keep power plants online.; Protect civilians at the wells.
- **Enemy AI:** swarm_raid (hard). Hit wells first. Swarm the city if wells hold. Withdraw if constructs are destroyed in mass.

By 2084 water stress in the Sahel is a strategic fact, not a forecast. Megacity corridors depend on aquifer grids, desalination links, and power that cannot fail for long. A swarm-equipped raiding force tries to seize the Harmattan wells and bargain with thirst. Captain Imani Okoye commands mixed human and construct companies of the Sahel Water Compact. Lattice constructs, swarm titans, and directed-energy air defense must hold the wells and break the assault. This future is extrapolated from present climate stress, urban growth, and autonomous weapons, not from a cartoon collapse. Keep Okoye alive. If the wells fall, the city cannot fight and cannot drink. If the grid holds, the raid fails and the compact keeps a fragile peace around the water that everyone needs.

*Historical note:* This mission is speculative. It extrapolates from Sahel climate stress, urban water dependence, and the spread of autonomous systems. No real 2084 event is claimed.

#### The Equatorial Tether

- **Id:** `hc_tomorrow_4`
- **Date:** November 2112
- **Location:** Equatorial ground station and lunar south-pole ice depot
- **Ages:** 16
- **Playable civ:** `hciv_tether_2112` (closest `civ_aether`)
- **Hero:** `hero_haddad_campaign` / skirmish `hero_a16`
- **Map:** large / large_islands. Tether Authority holds the ground station. A rival drop force tries to seize the station and the ice-depot uplink.
- **Terrain:** Equatorial coast, tether ground station, and orbital drop zones. Rivers: None. Coasts: Open ocean around the station island.
- **Primary objectives:** Keep Commander Haddad alive.; Hold the tether ground station.; Repel the orbital drop.
- **Secondary objectives:** Keep shield anchors powered.; Protect the elevator wonder.
- **Enemy AI:** orbital_drop (hard). Drop on the station. Contest the sea with corvettes. Target shield anchors.

By 2112 an equatorial tether and lunar ice depots have become the cheap road to orbit. Whoever holds the ground station holds the schedule of launches, fuel, and military lift. A rival authority tries to seize the station with orbital drops and sea-skimming escorts, hoping to present the world with a finished fact before a coalition can assemble. Commander Leila Haddad leads the Tether Authority's drop-force defense. Grav-skimmers, orbital gunships, and shield anchors must keep the elevator online through the drop window. This is extrapolated from present launch economics, lunar ice interest, and the military value of cheap lift, not from space opera. Keep Haddad alive. If the station falls, the rival sets the terms of orbit. If it holds, the tether remains a shared bottleneck rather than a captured weapon.

*Historical note:* This mission is speculative. It extrapolates from reusable launch, lunar polar ice, and the strategic value of space logistics. No real 2112 event is claimed.

#### Cycler Lane

- **Id:** `hc_tomorrow_5`
- **Date:** April 2149
- **Location:** Earth-Mars cycler corridor and inner-belt foundries
- **Ages:** 17
- **Playable civ:** `hciv_cycler_2149` (closest `civ_aether`)
- **Hero:** `hero_varga_campaign` / skirmish `hero_a17`
- **Map:** huge / twin_continents. Cycler Compact escorts convoys between terminals. Raiders try to seize foundries and close the lane.
- **Terrain:** Two industrial landmasses representing Earth-side and Mars-side terminals, with a contested lane between. Rivers: None. Coasts: Terminal harbors.
- **Primary objectives:** Keep Marshal Varga alive.; Escort the convoy to the far terminal.; Destroy the raider foundry.
- **Secondary objectives:** Keep at least two dreadnoughts alive.; Do not fire relativistic weapons at civilian terminals.
- **Enemy AI:** convoy_raid (hard). Hit the convoy. Defend the foundry. Use siege titans against escorts.

By 2149 Earth, Mars, and the inner-belt foundries trade on cycler schedules. The lane is not a battlefield by nature; it is a supply line whose delay can idle whole settlements. Raiders try to seize a foundry and close the corridor, betting that insurance markets and nervous governments will do the rest. Marshal Tomas Varga escorts the convoy with hover-dreadnoughts, siege titans, and void interceptors. Relativistic weapons exist as deterrents and last-resort siege tools; firing them at civilian terminals is forbidden by the compact's own rules. This future is extrapolated from present space-industry plans and the old logic of convoy war. Keep Varga alive. If the convoy dies, Mars and the belt starve of parts. If the foundry falls, the lane reopens and the raid fails.

*Historical note:* This mission is speculative. It extrapolates from Mars cycler concepts, asteroid industry proposals, and convoy warfare. No real 2149 event is claimed.

#### Verified Ascendance

- **Id:** `hc_tomorrow_6`
- **Date:** September 2188
- **Location:** A continental core campus and three rival compute fortresses
- **Ages:** 18
- **Playable civ:** `hciv_wardens_2188` (closest `civ_aether`)
- **Hero:** `hero_chen_campaign` / skirmish `hero_a18`
- **Map:** gigantic / highlands. Core Wardens must bring a verified Singularity Core online while rival cores try to cascade first.
- **Terrain:** Hardened campuses, shield grids, and mountain approaches. Rivers: None. Coasts: None.
- **Primary objectives:** Keep Warden Chen alive.; Build and defend the Singularity Core for 5 minutes.; Prevent rival cores from completing first.
- **Secondary objectives:** Keep shield anchors powered.; Destroy both rival campuses.
- **Enemy AI:** core_race (brutal). Rush a rival core. Attack the player campus. Use harbingers against shields.

By 2188 several polities can attempt a Singularity Core, and none of them trusts the others to do it safely. The danger is not a movie villain. It is a verification failure: a core that comes online without shared controls, audit, and a kill path. Warden Sera Chen leads the Core Wardens. They must build a verified core and hold it for five minutes while rival campuses try to cascade first. Avatars, colossi, and harmonizers fight a containment war around power and shields. This future is extrapolated from present arguments about advanced AI, compute concentration, and treaty verification. Keep Chen alive. If a rival core completes first, the wardens lose the chance to set the rules. If the verified core holds, ascendance happens under watch rather than in a race with no brakes.

*Historical note:* This mission is speculative. It extrapolates from present AI safety debates, compute concentration, and arms-control verification. No real 2188 event is claimed.

