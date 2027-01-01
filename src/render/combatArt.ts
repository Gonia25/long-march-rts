/** Art direction only. Keys are content IDs, never gameplay handles.
 * An entry describes how a confirmed event looks, not what an actor can do.
 * Compile the three small tables once; consumers cache them by catalog index. */
export type Surface =
  | "cloth" | "guard" | "mounted" | "machine" | "armor" | "air" | "woodHull" | "metalHull"
  | "sub" | "wood" | "stone" | "concrete" | "energy" | "earth" | "water";

export const familyProfile = {
  work: "utility",
  scout: "utility",
  blunt: "blunt",
  blade: "blade",
  pole: "pierce",
  sling: "stone",
  bow: "arrow",
  crossbow: "arrow",
  stone: "stone",
  ram: "ram",
  mounted: "blade",
  mounted_pole: "pierce",
  mounted_bow: "arrow",
  mounted_rifle: "rifle",
  powder: "powder",
  rifle: "rifle",
  rapid: "rifle",
  burst: "burst",
  shell: "shell",
  tank: "shell",
  wheel: "shell",
  rocket: "rocket",
  volley: "rocket",
  aa: "aa",
  fixedwing: "air",
  bomber: "burst",
  hover_air: "air",
  balloon: "utility",
  hover_ground: "energy",
  naval_arrow: "arrow",
  naval_heavy: "shell",
  naval_rocket: "rocket",
  naval_energy: "energy",
  workboat: "utility",
  transportboat: "utility",
  sub: "naval",
  carrier: "utility",
  powered: "energy",
  energy: "energy",
  pulse: "energy",
  beam: "energy",
  energy_blade: "blade",
  energy_heavy: "energy",
  plasma: "energy",
  walker_heavy: "energy",
  walker_beam: "energy",
  carrier_mech: "energy",
  cast: "utility",
  cast_machine: "utility",
  support: "support",
  support_machine: "support",
  stealth_blade: "blade",
  stealth_ranged: "rifle",
  avatar: "energy",
} as const;
export type ArtFamily = keyof typeof familyProfile;
export type ContactProfile = (typeof familyProfile)[ArtFamily];
export interface CombatArt {
  family: ArtFamily;
  profile: ContactProfile;
  surface: Surface;
}

const actors = new Map<string, CombatArt>();
function actor(id:string, family:ArtFamily, surface:Surface, profile:ContactProfile=familyProfile[family]):void {
  actors.set(id, {family,profile,surface});
}

actor("civilian", "work", "cloth");
actor("clubman", "blunt", "guard");
actor("rock_slinger", "sling", "cloth");
actor("spiked_ram_cart", "ram", "machine");
actor("trail_scout", "scout", "cloth");
actor("hearth_shaman", "support", "cloth");
actor("hero_a1", "blunt", "guard");
actor("shortbowman", "bow", "cloth");
actor("storm_caller", "cast", "cloth");
actor("flint_spearman", "pole", "cloth");
actor("fishing_raft", "workboat", "woodHull");
actor("log_ferry", "transportboat", "woodHull");
actor("hero_a2", "pole", "guard");
actor("copper_axeman", "blade", "guard");
actor("copper_war_cart", "ram", "machine");
actor("scout_rider", "mounted", "mounted");
actor("river_galley", "naval_arrow", "woodHull");
actor("hero_a3", "blade", "guard");
actor("composite_bow", "bow", "cloth");
actor("scout_hound", "scout", "cloth");
actor("temple_oracle", "support", "cloth");
actor("alloy_phalanx", "pole", "cloth");
actor("fishing_boat", "workboat", "woodHull");
actor("troop_galley", "transportboat", "woodHull");
actor("horse_archer", "mounted_bow", "mounted");
actor("torsion_catapult", "stone", "machine");
actor("hero_a4", "blade", "guard");
actor("merc_veiled_blade", "stealth_blade", "cloth");
actor("merc_sellsword_pike", "pole", "cloth");
actor("legionary", "blade", "guard");
actor("battering_ram", "ram", "armor");
actor("cataphract", "mounted", "mounted");
actor("war_trireme", "naval_arrow", "woodHull");
actor("heavy_quadrireme", "naval_heavy", "woodHull");
actor("hero_a5", "mounted", "mounted");
actor("merc_desert_raider", "mounted", "mounted");
actor("bastion_swordsman", "blade", "guard");
actor("heavy_crossbow", "crossbow", "cloth");
actor("elder_prophet", "cast", "cloth");
actor("bastion_knight", "mounted_pole", "mounted");
actor("trebuchet", "stone", "machine");
actor("hero_a6", "mounted_pole", "mounted");
actor("matchlock_gunner", "powder", "cloth");
actor("siege_breacher_wagon", "shell", "armor");
actor("field_chaplain", "support", "cloth");
actor("halberdier", "pole", "cloth");
actor("field_cannon", "shell", "machine");
actor("war_galleon", "naval_heavy", "woodHull");
actor("hero_a7", "powder", "guard");
actor("merc_apothecary_hitman", "stealth_blade", "cloth");
actor("merc_silenced_hitman", "stealth_ranged", "cloth");
actor("merc_privateer_sapper", "work", "cloth");
actor("assault_grenadier", "burst", "guard");
actor("line_musketeer", "powder", "cloth");
actor("obs_balloon", "balloon", "air");
actor("cuirassier", "mounted", "mounted");
actor("frigate", "naval_heavy", "woodHull");
actor("dragoon", "mounted_rifle", "mounted");
actor("sharpshooter", "stealth_ranged", "cloth");
actor("field_medic", "support", "cloth");
actor("hero_a8", "mounted_rifle", "mounted");
actor("breech_rifleman", "rifle", "cloth");
actor("steam_trawler", "workboat", "metalHull");
actor("steam_transport", "transportboat", "metalHull");
actor("ironclad", "naval_heavy", "metalHull");
actor("gatling_team", "rapid", "cloth");
actor("hero_a9", "shell", "armor");
actor("trench_stormtrooper", "burst", "guard");
actor("trench_rifleman", "rifle", "cloth");
actor("landship_tank", "tank", "armor");
actor("recon_jeep", "wheel", "machine", "rifle");
actor("at_rifleman", "rifle", "cloth");
actor("armored_car", "wheel", "machine");
actor("gunboat_destroyer", "naval_heavy", "metalHull");
actor("recon_gun_truck", "wheel", "machine", "rifle");
actor("heavy_howitzer", "shell", "machine");
actor("heavy_mg", "rapid", "cloth");
actor("mobile_flak", "aa", "machine");
actor("biplane_fighter", "fixedwing", "air");
actor("biplane_bomber", "bomber", "air");
actor("attack_sub", "sub", "sub");
actor("hero_a10", "burst", "guard");
actor("aa_gun_squad", "aa", "cloth");
actor("merc_venom_hitman", "stealth_blade", "cloth");
actor("merc_contract_marksman", "stealth_ranged", "cloth");
actor("merc_shock_flamer", "burst", "guard");
actor("smg_trooper", "rapid", "cloth");
actor("bazooka_squad", "rocket", "cloth");
actor("medium_ap_tank", "tank", "armor");
actor("dreadnought_bb", "naval_heavy", "metalHull");
actor("modern_sniper", "stealth_ranged", "cloth");
actor("trauma_team", "support", "cloth");
actor("prop_interceptor", "fixedwing", "air");
actor("dive_bomber", "bomber", "air");
actor("fleet_carrier", "carrier", "metalHull");
actor("hero_a11", "shell", "armor");
actor("assault_marine", "rifle", "cloth");
actor("heavy_he_tank", "tank", "armor");
actor("weather_controller", "cast_machine", "machine");
actor("main_battle_tank", "tank", "armor");
actor("missile_destroyer", "naval_rocket", "metalHull");
actor("rocket_artillery", "volley", "machine");
actor("autocannon_squad", "rapid", "cloth");
actor("mobile_sam", "aa", "machine");
actor("supersonic_jet", "fixedwing", "air");
actor("nuclear_sub", "sub", "sub");
actor("manpads_squad", "aa", "cloth");
actor("attack_heli", "hover_air", "air");
actor("hero_a12", "rifle", "armor");
actor("exo_breacher", "powered", "guard", "burst");
actor("exo_trooper", "rifle", "guard");
actor("sensor_drone", "hover_air", "air");
actor("psi_splicer", "support", "cloth");
actor("atgm_squad", "rocket", "cloth");
actor("stealth_bomber", "bomber", "air");
actor("supercarrier", "carrier", "metalHull");
actor("hero_a13", "energy", "guard");
actor("merc_bionanite_saboteur", "stealth_blade", "cloth");
actor("merc_phantom_saboteur", "stealth_ranged", "cloth", "energy");
actor("merc_rogue_exo", "powered", "guard");
actor("pulse_vanguard", "pulse", "guard");
actor("siege_walker", "walker_heavy", "armor");
actor("auto_harvester_ship", "workboat", "metalHull");
actor("hover_carrier", "hover_ground", "metalHull", "utility");
actor("railgun_tank", "energy_heavy", "armor");
actor("fast_hover_skimmer", "hover_ground", "machine");
actor("railgun_cruiser", "naval_energy", "metalHull");
actor("rail_sniper", "stealth_ranged", "cloth", "energy");
actor("nano_medic", "support_machine", "machine");
actor("laser_aa_walker", "walker_beam", "armor");
actor("stealth_fighter", "fixedwing", "air");
actor("stealth_gunship", "hover_air", "air");
actor("combat_walker", "walker_heavy", "armor");
actor("hero_a14", "energy", "armor");
actor("aa_mech", "walker_beam", "armor");
actor("synth_construct", "powered", "machine");
actor("plasma_artillery", "plasma", "machine");
actor("plasma_suppressor", "pulse", "machine");
actor("drone_sub", "sub", "sub");
actor("de_aa_squad", "beam", "guard");
actor("swarm_titan", "carrier_mech", "armor");
actor("hero_a15", "energy_heavy", "armor");
actor("singularity_vanguard", "energy_blade", "guard");
actor("recon_satellite", "hover_air", "air");
actor("singularity_harmonizer", "support", "guard");
actor("singularity_harbinger", "cast_machine", "armor");
actor("rail_lance_inf", "energy_heavy", "guard");
actor("orbital_corvette", "naval_energy", "metalHull");
actor("grav_skimmer", "hover_ground", "machine");
actor("orbital_bomber", "bomber", "air");
actor("drone_carrier", "carrier", "metalHull");
actor("orbital_gunship", "hover_air", "air");
actor("hero_a16", "energy", "armor");
actor("merc_singularity_saboteur", "stealth_blade", "cloth");
actor("merc_void_saboteur", "stealth_ranged", "cloth", "energy");
actor("merc_void_corsair", "hover_air", "air");
actor("stellar_siege_titan", "walker_heavy", "armor");
actor("hover_dreadnought", "hover_ground", "armor");
actor("relativistic_cannon", "energy_heavy", "armor");
actor("plasma_sea_fortress", "naval_energy", "metalHull");
actor("phase_sniper", "stealth_ranged", "cloth", "energy");
actor("bio_restorer", "support_machine", "machine");
actor("orbital_pd_skimmer", "hover_ground", "armor");
actor("void_interceptor", "fixedwing", "air");
actor("hero_a17", "energy", "armor");
actor("singularity_avatar", "avatar", "armor");
actor("singularity_colossus", "walker_beam", "armor");
actor("hero_a18", "energy", "armor");

const unknown:CombatArt = {family:"scout",profile:"utility",surface:"cloth"};
export function unitArt(id:string):CombatArt {
  return actors.get(id) ?? unknown;
}

/** A utility role need not be unarmed. Only a confirmed native attack
 * can use these secondary cues. Scanning, hauling, idle deck activity
 * and proximity to a damaged actor never call this path. */
export function confirmedProfile(id:string):ContactProfile {
  switch(id) {
    case "scout_hound": return "blunt";
    case "merc_privateer_sapper": return "ram";
    case "fleet_carrier": return "shell";
    case "supercarrier": return "rocket";
    case "drone_carrier": return "energy";
    default: return unitArt(id).profile;
  }
}

export type StructureSurface = "wood" | "earth" | "stone" | "armor" | "energy" | "concrete";
const structures = new Map<string, {surface:StructureSurface | "evolving"; profile:ContactProfile}>();
function structure(id:string, surface:StructureSurface | "evolving", profile:ContactProfile):void {
  structures.set(id,{surface,profile});
}

structure("home_base", "evolving", "utility");
structure("supply_outpost", "evolving", "utility");
structure("granary_silo", "evolving", "utility");
structure("timber_yard", "evolving", "utility");
structure("farm_plot", "earth", "utility");
structure("dwelling", "evolving", "utility");
structure("water_well", "evolving", "utility");
structure("sanctuary", "evolving", "utility");
structure("field_clinic", "evolving", "utility");
structure("research_hall", "evolving", "utility");
structure("war_crucible", "evolving", "utility");
structure("power_plant", "armor", "utility");
structure("war_camp", "evolving", "utility");
structure("sling_grounds", "evolving", "utility");
structure("cartwright_pit", "evolving", "utility");
structure("dockyard", "evolving", "utility");
structure("corral_stables", "evolving", "utility");
structure("mercenary_guild", "evolving", "utility");
structure("armor_foundry", "armor", "utility");
structure("airfield", "armor", "utility");
structure("cyber_foundry", "armor", "utility");
structure("stone_wall", "stone", "utility");
structure("wall_gate", "evolving", "utility");
structure("watchtower", "evolving", "arrow");
structure("citadel_fort", "stone", "arrow");
structure("flak_battery", "armor", "aa");
structure("radar_array", "armor", "utility");
structure("strategic_silo", "armor", "burst");
structure("shield_anchor", "energy", "utility");
structure("wonder_grand_aqueduct", "stone", "utility");
structure("wonder_iron_spire", "stone", "utility");
structure("wonder_world_observatory", "armor", "utility");
structure("wonder_orbital_elevator", "energy", "utility");
structure("wonder_singularity_core", "energy", "utility");
structure("palisade_wall", "wood", "utility");
structure("concrete_wall", "concrete", "utility");
structure("energy_wall", "energy", "utility");
structure("guard_tower", "evolving", "arrow");
structure("cannon_tower", "stone", "shell");
structure("mg_tower", "armor", "rifle");
structure("missile_tower", "armor", "rocket");
structure("laser_tower", "energy", "energy");
structure("timber_fort", "wood", "arrow");
structure("castle_keep", "stone", "arrow");
structure("star_fort", "stone", "shell");
structure("bunker_fort", "concrete", "rifle");
structure("future_fortress", "energy", "energy");
structure("sam_site", "armor", "aa");
structure("laser_point_defense", "energy", "energy");

export function buildingProfile(id:string):ContactProfile {
  return structures.get(id)?.profile ?? "utility";
}

export function buildingSurface(id:string, age=1):StructureSurface {
  const surface=structures.get(id)?.surface;
  // Match the actual skin cutovers, not the player's age alone. Cultivated
  // soil stays exposed under the mechanical farm until the greenhouse.
  if (id==="farm_plot" && age>=13) return "armor";
  if (surface!=="evolving") return surface ?? "wood";
  if (id==="field_clinic") return age<14 ? "wood" : "armor";
  if (age>=13) return "armor";
  if (age>=9) return id==="granary_silo" ? "armor" : "concrete";
  if (id==="water_well" || id==="research_hall" || id==="mercenary_guild" ||
      id==="war_crucible" || id==="guard_tower") return "stone";
  if (id==="timber_yard" || id==="corral_stables" || id==="dockyard") return "wood";
  return age<4 ? "wood" : "stone";
}

export function hasUnitArt(id:string):boolean { return actors.has(id); }
export function hasBuildingArt(id:string):boolean { return structures.has(id); }
