/**
 * Visual recipes keyed by the catalogue, independent of production, upgrades
 * and unit stats. A survivor keeps the finish of the model that was trained.
 * Heroes use the period's commander silhouette, not individual likenesses.
 */
export type Costume =
  | "bow" | "spear" | "axe" | "blade" | "shield" | "crossbow"
  | "oracle" | "leader" | "healer" | "assassin" | "shooter" | "scout"
  | "longarm" | "marksman" | "heavy" | "launcher" | "avatar";
export type Model = Costume
  | "horse" | "cart" | "engine" | "carriage" | "truck" | "armor" | "hover" | "walker"
  | "raft" | "sail" | "steamer" | "warship" | "carrier" | "sub"
  | "balloon" | "prop" | "jet" | "rotor" | "drone";
export interface Finish {
  cloth:number;
  lining:number;
  shell:number;
  metal:number;
  trim:number;
  glass:number;
}
export interface Look extends Finish {
  id:string;
  model:Model;
  period:number;
}

const looks=new Map<string,Look>();
function collection(period:number,cloth:number,lining:number,shell:number,metal:number,trim:number,glass:number,
  patterns:Partial<Record<Model,string>>):void {
  for(const [model,ids] of Object.entries(patterns)) {
    for(const id of ids.split(" ")) {
      looks.set(id,{id,period,model:model as Model,cloth,lining,shell,metal,trim,glass});
    }
  }
}

// Ochre hide and fibre give way to copper, bronze, dyed linen and steel.
collection(2,0xa57a50,0x59402b,0xb28c63,0x8b8172,0xe0b585,0xf2d791,{
  bow:"shortbowman", spear:"flint_spearman", oracle:"storm_caller",
  raft:"fishing_raft log_ferry", leader:"hero_a2",
});
collection(3,0xd6c69e,0x723d23,0xad6741,0xc68150,0xffce80,0xffbd62,{
  axe:"copper_axeman", cart:"copper_war_cart", horse:"scout_rider", sail:"river_galley", leader:"hero_a3",
});
collection(4,0x7d7158,0x38322c,0xbb8e4e,0x9a7b4b,0xf5d488,0xefd99d,{
  bow:"composite_bow", scout:"scout_hound", oracle:"temple_oracle", spear:"alloy_phalanx merc_sellsword_pike",
  sail:"fishing_boat troop_galley", horse:"horse_archer", engine:"torsion_catapult", leader:"hero_a4",
  assassin:"merc_veiled_blade",
});
collection(5,0x822e22,0x472c1f,0x88654d,0xbe9b6b,0xf0c568,0xffca70,{
  blade:"legionary", cart:"battering_ram", horse:"cataphract merc_desert_raider hero_a5", sail:"war_trireme heavy_quadrireme",
});
collection(6,0x44516b,0x3a3027,0x8c8880,0xa5acac,0xd6b46b,0xeee9c7,{
  blade:"bastion_swordsman", crossbow:"heavy_crossbow", horse:"bastion_knight hero_a6",
  engine:"trebuchet", oracle:"elder_prophet",
});

// Wool broadcloth, brass facings, black powder and scorched iron.
collection(7,0x555562,0x45332a,0x877263,0xa69b8a,0xebbf79,0xd5ead9,{
  longarm:"matchlock_gunner", cart:"siege_breacher_wagon", oracle:"field_chaplain",
  spear:"halberdier", carriage:"field_cannon", sail:"war_galleon", leader:"hero_a7",
  assassin:"merc_apothecary_hitman", shooter:"merc_silenced_hitman", blade:"merc_privateer_sapper",
});
collection(8,0x344565,0xc9bc96,0xc4b688,0x9b9b8e,0xf6d283,0xf5d17c,{
  longarm:"assault_grenadier line_musketeer", balloon:"obs_balloon",
  horse:"cuirassier dragoon hero_a8", sail:"frigate", marksman:"sharpshooter", healer:"field_medic",
});
collection(9,0x45566d,0x554636,0x495155,0x938978,0xd5ae6a,0xecc890,{
  longarm:"breech_rifleman", steamer:"steam_trawler steam_transport ironclad",
  carriage:"gatling_team", leader:"hero_a9",
});

// Webbing and canvas, worn enamel, naval grey and smoked canopies.
collection(10,0x83704d,0x493b2d,0x756449,0x888574,0xc0ae7a,0x80a7b2,{
  longarm:"trench_stormtrooper trench_rifleman", marksman:"at_rifleman", armor:"landship_tank",
  truck:"recon_jeep armored_car recon_gun_truck mobile_flak", warship:"gunboat_destroyer",
  carriage:"heavy_howitzer", heavy:"heavy_mg aa_gun_squad merc_shock_flamer",
  prop:"biplane_fighter biplane_bomber", sub:"attack_sub", leader:"hero_a10",
  assassin:"merc_venom_hitman", shooter:"merc_contract_marksman",
});
collection(11,0x70714f,0x454638,0x787957,0x909385,0xc2b181,0x90c0d6,{
  longarm:"smg_trooper", launcher:"bazooka_squad", armor:"medium_ap_tank", warship:"dreadnought_bb",
  marksman:"modern_sniper", healer:"trauma_team", prop:"prop_interceptor dive_bomber",
  carrier:"fleet_carrier", leader:"hero_a11",
});
collection(12,0x79795b,0x434538,0x6c715f,0x9ea5a0,0xc2bda2,0x86bfca,{
  longarm:"assault_marine", armor:"heavy_he_tank main_battle_tank rocket_artillery",
  truck:"weather_controller mobile_sam", warship:"missile_destroyer",
  heavy:"autocannon_squad", jet:"supersonic_jet", sub:"nuclear_sub",
  launcher:"manpads_squad", rotor:"attack_heli", leader:"hero_a12",
});

// Carbon, fitted ceramic, segmented reactor housings and small optical inlays.
collection(13,0x394150,0x252a31,0x676a74,0xb2a998,0xd0b986,0x49e3ff,{
  shield:"exo_breacher", longarm:"exo_trooper", drone:"sensor_drone", oracle:"psi_splicer",
  launcher:"atgm_squad", jet:"stealth_bomber", carrier:"supercarrier", leader:"hero_a13",
  assassin:"merc_bionanite_saboteur", marksman:"merc_phantom_saboteur", heavy:"merc_rogue_exo",
});
collection(14,0x37504c,0x353237,0xc0b7a6,0x837d73,0xf4d596,0x36f1e8,{
  longarm:"pulse_vanguard", walker:"siege_walker laser_aa_walker combat_walker aa_mech",
  warship:"auto_harvester_ship railgun_cruiser", hover:"hover_carrier fast_hover_skimmer",
  armor:"railgun_tank", marksman:"rail_sniper", drone:"nano_medic",
  jet:"stealth_fighter", rotor:"stealth_gunship", leader:"hero_a14",
});
collection(15,0x614282,0x2e283d,0x9a92a8,0xe0d5c8,0xe8ce8b,0xca76ff,{
  shield:"synth_construct", armor:"plasma_artillery", walker:"plasma_suppressor swarm_titan",
  sub:"drone_sub", launcher:"de_aa_squad", leader:"hero_a15",
});
collection(16,0x27525c,0x303341,0xddd0b6,0x827876,0xd2b374,0xb574ff,{
  blade:"singularity_vanguard", drone:"recon_satellite", oracle:"singularity_harmonizer singularity_harbinger",
  launcher:"rail_lance_inf", warship:"orbital_corvette", hover:"grav_skimmer", jet:"orbital_bomber",
  carrier:"drone_carrier", rotor:"orbital_gunship", leader:"hero_a16",
  assassin:"merc_singularity_saboteur merc_void_saboteur", shooter:"merc_void_corsair",
});
collection(17,0x503966,0x27242b,0x71676b,0xbfb29d,0xeac592,0x49f9eb,{
  walker:"stellar_siege_titan", hover:"hover_dreadnought orbital_pd_skimmer", armor:"relativistic_cannon",
  warship:"plasma_sea_fortress", marksman:"phase_sniper", healer:"bio_restorer",
  jet:"void_interceptor", leader:"hero_a17",
});
collection(18,0x574887,0x332c48,0xe7d9bc,0xb29f8a,0xf4d68e,0x9af8ff,{
  avatar:"singularity_avatar", walker:"singularity_colossus", leader:"hero_a18",
});

// Keep allied specialists legible in the same cohort, especially the two
// light/dark Orbital pairs that share a production site and body plan.
function tailor(id:string,finish:Partial<Finish>):void {
  Object.assign(looks.get(id)!,finish);
}
// Command livery repeats the field and the hem across shoulder, sash,
// crest and caparison. The unit's owner still supplies the team colour.
tailor("hero_a2",{cloth:0x285970,lining:0x1d394e,trim:0xf9cb6b,metal:0xcca34c});
tailor("hero_a3",{cloth:0x73433c,shell:0xac6a39,metal:0xc8814e,trim:0xffcf7a});
tailor("hero_a4",{cloth:0x9d1527,shell:0xdec697,metal:0xc09447,trim:0xffdc87});
tailor("hero_a5",{cloth:0x2d356e,shell:0xd9be78,metal:0xbb9558,trim:0xffd260});
tailor("hero_a6",{cloth:0x234687,shell:0x91a3b5,metal:0xc1bba7,trim:0xf6c161});
tailor("hero_a7",{cloth:0x922c23,lining:0x63302d,metal:0xc89650,trim:0xf4c167});
tailor("hero_a8",{cloth:0x22375a,lining:0xe9dec7,metal:0xc59751,trim:0xf6c462});
tailor("hero_a9",{cloth:0x243650,lining:0x2f2536,trim:0xd59445});
tailor("hero_a10",{cloth:0x39332e,lining:0x615547,trim:0xe0b05a});
tailor("hero_a11",{cloth:0x51593d,shell:0x43442e,lining:0x382016,trim:0xefe7cb});
tailor("hero_a12",{cloth:0xa29768,lining:0x534733,trim:0xdec794});
tailor("hero_a15",{cloth:0x673c77,shell:0xeddcca,metal:0xe6bb61,glass:0xf0acfa});
tailor("flint_spearman",{cloth:0x98603f,lining:0x453731,metal:0x95968d});
tailor("shortbowman",{cloth:0x70834a,lining:0x4c3a1e,trim:0xffc941});
tailor("copper_axeman",{cloth:0x70392a,shell:0xcc8050,trim:0xffc573});
tailor("composite_bow",{cloth:0x923537,metal:0xc89c52,trim:0xffe6ba});
tailor("legionary",{cloth:0xb12920,shell:0x817364,metal:0xc2904f,trim:0xffda73});
tailor("cataphract",{cloth:0x702764,shell:0xc29552,metal:0xc89b5c,trim:0xffda75});
tailor("bastion_swordsman",{cloth:0x334a6a,shell:0x718195,metal:0xb9c5cb,trim:0xf3c468});
tailor("bastion_knight",{cloth:0x274686,shell:0x9ba4b4,trim:0xe9ca83});
tailor("field_medic",{cloth:0xe0d5bf,lining:0x822e27,trim:0xfef5d5});
tailor("field_chaplain",{cloth:0x523c60,lining:0x2b2034,trim:0xe3bd71});
tailor("matchlock_gunner",{cloth:0x975032,shell:0xa46e3b,trim:0xf1ba57});
tailor("line_musketeer",{cloth:0x902d2b,lining:0xe8ddbf,shell:0xf8e7c7,trim:0xffcb76});
tailor("assault_grenadier",{cloth:0x2a4669,lining:0xe3bd70,shell:0x754133,trim:0xffce73});
tailor("cuirassier",{cloth:0xa43035,shell:0x9ea5b3,metal:0xbdc9cc});
tailor("dragoon",{cloth:0x335143,shell:0xc59568,trim:0xf6d598});
tailor("trauma_team",{cloth:0x586348,lining:0x3c453a,shell:0x77836b,trim:0xe7ded4});
tailor("merc_contract_marksman",{cloth:0x74503a,lining:0x362827});
tailor("merc_venom_hitman",{cloth:0x3d3449,lining:0x342139,glass:0xca81fd});
tailor("merc_bionanite_saboteur",{cloth:0x163f3c,lining:0x1f2925,shell:0x38625c,glass:0x8bf6a7});
tailor("exo_breacher",{shell:0x5d6260,lining:0x282b30,trim:0xfaae42,glass:0xffc063});
tailor("atgm_squad",{shell:0x796c59,lining:0x2e3332,metal:0xd0824b,glass:0xffcb6b});
tailor("rail_lance_inf",{shell:0xd8c6a2,lining:0x282541,trim:0xf4d983,glass:0xf4c28a});
tailor("singularity_vanguard",{shell:0x44354c,lining:0x292430,metal:0xcbb796,glass:0xffc3e7});
tailor("phase_sniper",{shell:0x4b3b64,lining:0x383252,metal:0xe5cdf5,glass:0xe6a8ff});
tailor("bio_restorer",{shell:0xe0e4cd,lining:0x396859,metal:0xcedab6,glass:0x7affb5});
tailor("singularity_avatar",{cloth:0x634575,shell:0xf0e7dc,metal:0xcba363,glass:0xffdbac});
tailor("storm_caller",{cloth:0x8b6844,shell:0xbf945f});
tailor("temple_oracle",{cloth:0xe3cd9c,lining:0x854623});
tailor("elder_prophet",{cloth:0x423529,lining:0x78706a});
tailor("merc_veiled_blade",{cloth:0x473638,shell:0x89533a});
tailor("merc_apothecary_hitman",{cloth:0x52402c,metal:0xcd8e45});
tailor("merc_silenced_hitman",{cloth:0x4d2b29,metal:0x926245});
tailor("trench_stormtrooper",{cloth:0x6e735f,shell:0x50594d});
tailor("aa_gun_squad",{cloth:0x596052,metal:0x999382});
tailor("merc_shock_flamer",{cloth:0x794332,metal:0xb97f52});
tailor("merc_privateer_sapper",{cloth:0x5d3431,metal:0xb58858});
tailor("merc_desert_raider",{cloth:0xa66b43,shell:0xd8bd8d});
tailor("merc_rogue_exo",{cloth:0x5a342c,shell:0x846959});
tailor("merc_phantom_saboteur",{lining:0x4b443d,metal:0x716052});
tailor("rail_sniper",{lining:0xb3a786,shell:0xcfbd8e});
tailor("singularity_harmonizer",{lining:0xa49786,cloth:0x416769,shell:0xe9dabf});
tailor("singularity_harbinger",{lining:0x221b30,shell:0x554951,cloth:0x31263e,glass:0x914cef});
tailor("merc_singularity_saboteur",{cloth:0x29293a,lining:0x33474b,shell:0x534759,glass:0xf7b459});
tailor("merc_void_saboteur",{cloth:0x26193e,lining:0x18152c,shell:0x352146,metal:0x795baa,glass:0xce93ff});
tailor("merc_void_corsair",{lining:0x373036,cloth:0x284449,shell:0x897a69});
tailor("hero_a13",{lining:0x312432,cloth:0x592f4a,shell:0x947b85,metal:0xdec99d,glass:0xb8edff});
tailor("hero_a14",{cloth:0x28504b,shell:0x337668,lining:0x302f2a,metal:0xc78740,glass:0x8bedff});
tailor("hero_a16",{cloth:0x165869,shell:0x4ca091,metal:0xe9c5a1,glass:0x8bffef});
tailor("hero_a18",{cloth:0x373967,shell:0xefe5ce,metal:0xfad072,glass:0xf8cbff});
tailor("hero_a17",{cloth:0x3d245a,lining:0x231e21,shell:0x978777,metal:0xc38336,glass:0xff9e4e});

export function hasEraUnit(id:string):boolean { return looks.has(id); }
export function lookFor(id:string):Look {
  const look=looks.get(id);
  if(!look) throw new Error(`No later-age unit costume for ${id}`);
  return look;
}
