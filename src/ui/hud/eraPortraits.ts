/** The sheet is baked by tools/era-portraits.mjs in the order below. Keep
 * this independent of gameplay sorting and of the active renderer. */
export const eraPortraitIds=`
shortbowman storm_caller flint_spearman fishing_raft log_ferry hero_a2 water_well dockyard
stone_wall wall_gate watchtower copper_axeman copper_war_cart scout_rider river_galley hero_a3
corral_stables timber_fort composite_bow scout_hound temple_oracle alloy_phalanx fishing_boat troop_galley
horse_archer torsion_catapult hero_a4 merc_veiled_blade merc_sellsword_pike research_hall war_crucible mercenary_guild
guard_tower legionary battering_ram cataphract war_trireme heavy_quadrireme hero_a5 merc_desert_raider
field_clinic wonder_grand_aqueduct bastion_swordsman heavy_crossbow elder_prophet bastion_knight trebuchet hero_a6
citadel_fort castle_keep matchlock_gunner siege_breacher_wagon field_chaplain halberdier field_cannon war_galleon
hero_a7 merc_apothecary_hitman merc_silenced_hitman merc_privateer_sapper cannon_tower assault_grenadier line_musketeer obs_balloon
cuirassier frigate dragoon sharpshooter field_medic hero_a8 wonder_iron_spire star_fort
breech_rifleman steam_trawler steam_transport ironclad gatling_team hero_a9 concrete_wall trench_stormtrooper
trench_rifleman landship_tank recon_jeep at_rifleman armored_car gunboat_destroyer recon_gun_truck heavy_howitzer
heavy_mg mobile_flak biplane_fighter biplane_bomber attack_sub hero_a10 aa_gun_squad merc_venom_hitman
merc_contract_marksman merc_shock_flamer power_plant armor_foundry airfield flak_battery mg_tower bunker_fort
smg_trooper bazooka_squad medium_ap_tank dreadnought_bb modern_sniper trauma_team prop_interceptor dive_bomber
fleet_carrier hero_a11 radar_array wonder_world_observatory sam_site assault_marine heavy_he_tank weather_controller
main_battle_tank missile_destroyer rocket_artillery autocannon_squad mobile_sam supersonic_jet nuclear_sub manpads_squad
attack_heli hero_a12 strategic_silo missile_tower exo_breacher exo_trooper sensor_drone psi_splicer
atgm_squad stealth_bomber supercarrier hero_a13 merc_bionanite_saboteur merc_phantom_saboteur merc_rogue_exo energy_wall
pulse_vanguard siege_walker auto_harvester_ship hover_carrier railgun_tank fast_hover_skimmer railgun_cruiser rail_sniper
nano_medic laser_aa_walker stealth_fighter stealth_gunship combat_walker hero_a14 aa_mech cyber_foundry
future_fortress synth_construct plasma_artillery plasma_suppressor drone_sub de_aa_squad swarm_titan hero_a15
laser_tower laser_point_defense singularity_vanguard recon_satellite singularity_harmonizer singularity_harbinger rail_lance_inf orbital_corvette
grav_skimmer orbital_bomber drone_carrier orbital_gunship hero_a16 merc_singularity_saboteur merc_void_saboteur merc_void_corsair
shield_anchor wonder_orbital_elevator stellar_siege_titan hover_dreadnought relativistic_cannon plasma_sea_fortress phase_sniper bio_restorer
orbital_pd_skimmer void_interceptor hero_a17 singularity_avatar singularity_colossus hero_a18 wonder_singularity_core
`.trim().split(/\s+/);

const cells=new Map(eraPortraitIds.map((id,k)=>[id,k]));

/** Called inside the HUD's clipped 64×64 SVG. The browser caches one sheet. */
export function eraPortrait(doc:Document,id:string):SVGElement|undefined {
  const k=cells.get(id);
  if(k===undefined) return;
  const face=doc.createElementNS("http://www.w3.org/2000/svg","image");
  face.setAttribute("x",String(-64*(k%16)));
  face.setAttribute("y",String(-64*Math.floor(k/16)));
  face.setAttribute("width","1024");
  face.setAttribute("height","832");
  face.setAttribute("href",import.meta.env.BASE_URL+"assets/eras/portraits.webp");
  return face;
}
