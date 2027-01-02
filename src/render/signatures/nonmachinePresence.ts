import {CONVENTIONAL_PRESENCE} from "./conventionalPresence";
/** Native atlas V1/V2 presence, authored individually for real fitted era
 * human or mounted geometry. All values are dimensionless local presentation.
 * Nothing here drives native movement, action frequency, hit, contact, or fog.
 * No fallback, random generation, model replacement or new draw. */
export type Channels=readonly [number,number,number,number];
export interface NonMachinePresence {
 readonly id:string;readonly character:string;readonly body:'foot'|'horse'|'rolling'|'vessel'|'air';
 /** Quiet posture: forward pitch, breathing yaw, breathing roll, supported dip. */
 readonly idle:Channels;
 /** True travel: forward lean, counter-twist, lateral roll, upper-body compression. */
 readonly gait:Channels;
 /** Only outside the existing native contact frame: anticipatory pitch/twist,
  * recovery roll/dip. No invented action, delay, displacement or consequence. */
 readonly action:Channels;
}
const p=(id:string,character:string,body:NonMachinePresence['body'],idle:Channels,gait:Channels,action:Channels):NonMachinePresence=>({id,character,body,idle,gait,action});
const f=(id:string,character:string,idle:Channels,gait:Channels,action:Channels)=>p(id,character,'foot',idle,gait,action);
const h=(id:string,character:string,idle:Channels,gait:Channels,action:Channels)=>p(id,character,'horse',idle,gait,action);
// Individually chosen weight and asymmetry from each card; first priority is
// 62 real human/rider rigs. Primal fitted GLBs and the hound have independent
// native articulation and are not given a human approximation.
export const NONMACHINE_PRESENCE:Readonly<Record<string,NonMachinePresence>>=Object.freeze(Object.fromEntries([
 f('flint_spearman','Willow Brace · tall gathered shaft',[-.035,.056,.025,.014],[.092,.043,.039,.020],[.070,-.072,.048,.025]),
 f('shortbowman','Ribbon Release · light narrow shoulders',[.026,-.074,.042,.009],[.136,-.092,.046,.014],[.044,.112,-.055,.019]),
 f('storm_caller','Quiet storm · contained listening posture',[-.012,.045,-.043,.012],[.074,.047,.033,.016],[.055,-.095,-.071,.021]),
 f('hero_a2','Ancient command · composed breadth',[-.047,.062,-.026,.018],[.064,.070,.034,.023],[.087,.116,.061,.041]),
 f('copper_axeman','Bronze Bellows · shoulder-led heft',[.079,-.092,-.041,.039],[.143,.107,-.048,.045],[.132,-.168,-.089,.061]),
 f('hero_a3','Copper leader · measured burden',[-.033,-.071,.037,.019],[.093,-.059,.040,.026],[.105,.139,-.075,.044]),
 f('alloy_phalanx','Ranked Pillar · disciplined upright bracing',[-.059,.031,.018,.024],[.054,.031,.023,.028],[.091,-.073,.049,.043]),
 f('composite_bow','Silk Arc · relaxed shoulder curve',[.016,.098,-.034,.010],[.124,-.082,.041,.013],[.048,.133,.079,.023]),
 f('temple_oracle','Temple stillness · centered ceremonial body',[-.051,-.038,.023,.008],[.048,.035,.020,.013],[.041,.071,-.051,.019]),
 f('hero_a4','Marble Spiral · lively tall chest',[-.074,.086,.036,.010],[.108,.104,-.041,.019],[.098,.177,.081,.036]),
 f('merc_sellsword_pike','Long-carried pike · narrow veteran balance',[.032,-.059,.029,.017],[.075,-.047,.033,.024],[.085,.102,-.062,.037]),
 f('merc_veiled_blade','Veiled silhouette · small contained breath',[.092,.038,-.023,.024],[.123,.059,.028,.021],[.057,-.083,.038,.019]),
 f('legionary','Legion Marble · parade-ready shield-side body',[-.044,-.051,-.025,.023],[.079,.054,-.034,.026],[.112,-.121,-.059,.043]),
 f('bastion_swordsman','Bell Weight · heavy asymmetric diagonal',[.097,.094,-.047,.042],[.132,-.108,.058,.056],[.169,.184,-.102,.078]),
 f('heavy_crossbow','Bastion Hinge · broad compact burden',[.069,-.041,.022,.031],[.105,-.051,-.030,.038],[.117,-.102,.058,.060]),
 f('elder_prophet','Quiet prophet · dignified smaller steps',[-.048,.053,-.017,.009],[.048,-.043,.025,.013],[.036,.062,.047,.022]),
 f('halberdier','Tower Gate · tall measured shaft',[-.062,-.048,.024,.021],[.068,.052,-.031,.020],[.102,.125,-.069,.043]),
 f('matchlock_gunner','Velvet Shoulder · rough historical rhythm',[.058,.061,.042,.027],[.115,-.064,.047,.039],[.125,-.106,.084,.057]),
 f('field_chaplain','Chaplain · thoughtful solemn readiness',[-.028,-.057,.029,.016],[.067,.041,.027,.016],[.050,.078,-.059,.024]),
 f('hero_a7','Sultan’s Bow · dignified broad chest',[-.067,.076,-.028,.012],[.088,.072,.036,.025],[.129,-.143,.083,.045]),
 f('merc_apothecary_hitman','Apothecary quiet · narrow guarded stance',[.081,-.037,.026,.021],[.117,.052,-.030,.021],[.060,.091,.044,.026]),
 f('merc_privateer_sapper','Privateer · mobile sturdy asymmetry',[.056,.081,-.037,.028],[.139,-.087,.033,.028],[.105,-.112,-.083,.046]),
 f('merc_silenced_hitman','Measured reserve · still contained shoulders',[.085,-.032,-.020,.020],[.101,-.035,.024,.017],[.063,-.075,.036,.023]),
 f('assault_grenadier','Forge Stoop · broad energetic grounded upper body',[.081,.072,.046,.034],[.166,.084,-.057,.043],[.157,.143,-.095,.071]),
 f('line_musketeer','Parade Unwind · upright regularity',[-.046,.029,.019,.016],[.075,-.038,.026,.023],[.081,.067,.039,.035]),
 f('sharpshooter','Held Breath Release · quiet narrow silhouette',[.105,-.028,.015,.019],[.102,.034,.019,.014],[.049,-.068,.033,.020]),
 f('field_medic','Rescuer’s Bow · attentive gentle inclination',[.045,.049,-.031,.012],[.147,-.058,.038,.020],[.082,.071,-.053,.035]),
 f('breech_rifleman','Factory Rhythm · sturdy measured two-beat return',[.047,-.050,.031,.021],[.111,.071,-.038,.029],[.098,-.082,.071,.048]),
 f('hero_a9','Industrial command · collected chest',[-.066,-.060,.027,.014],[.081,-.066,.034,.024],[.096,.121,-.060,.040]),
 f('trench_rifleman','Boot-and-Shoulder Settle · grounded practical body',[.073,-.074,.039,.032],[.122,.069,-.047,.036],[.112,-.097,.078,.061]),
 f('trench_stormtrooper','Stout Turntable · compact purposeful energy',[.089,.083,-.038,.034],[.165,-.095,.051,.041],[.151,.159,-.094,.067]),
 f('at_rifleman','Long heavy silhouette · careful balance',[.067,-.043,.028,.029],[.089,-.045,.032,.037],[.115,.084,-.063,.055]),
 f('heavy_mg','Workhorse Compress · burdened two-stage fold',[.106,.058,-.036,.046],[.098,.057,-.039,.053],[.148,-.104,.094,.079]),
 f('aa_gun_squad','Crew-like stature · steady collective body',[.061,.044,.025,.029],[.091,-.059,.034,.037],[.103,.091,-.071,.056]),
 f('hero_a10','Gazi Composure · upright wartime stature',[-.073,.071,-.028,.012],[.076,.054,.028,.022],[.112,-.119,.066,.042]),
 f('merc_contract_marksman','Contract reserve · composed low center',[.091,.033,-.021,.021],[.108,-.038,.023,.016],[.055,.075,-.037,.022]),
 f('merc_shock_flamer','Burdened protector · broad stable chest',[.096,-.064,.032,.035],[.107,.055,-.039,.045],[.137,-.096,.073,.064]),
 f('merc_venom_hitman','Quiet covert silhouette · smallest controlled motion',[.082,-.024,.018,.017],[.103,.041,-.021,.015],[.051,-.066,.034,.021]),
 f('bazooka_squad','Sturdy carried-object body · calm stance',[.061,-.053,-.028,.024],[.096,.049,.037,.031],[.112,-.089,.073,.053]),
 f('smg_trooper','Street Rhythm · agile contained chest',[.065,.082,-.040,.021],[.177,-.093,.052,.027],[.114,.137,-.083,.047]),
 f('modern_sniper','Slate Shoulder Ease · precise narrow bearing',[.112,-.028,-.014,.016],[.094,.029,.017,.012],[.047,-.057,.031,.017]),
 f('trauma_team','Tandem Reassurance · coordinated urgent calm',[.047,-.061,.026,.013],[.157,.067,-.040,.021],[.079,-.073,.048,.031]),
 f('hero_a11','Armored Authority · actual upright native hero form',[-.081,-.057,-.024,.015],[.071,-.048,.027,.024],[.128,.104,-.071,.048]),
 f('assault_marine','Athletic Compress · athletic practical shoulder motion',[.058,.063,-.031,.019],[.170,.083,-.043,.025],[.111,-.109,.070,.043]),
 f('autocannon_squad','Braced team · broad burdened stance',[.087,-.051,.029,.033],[.109,-.061,.041,.038],[.132,.093,-.078,.065]),
 f('manpads_squad','Attentive specialist · long steady held form',[.039,.059,.023,.017],[.118,-.048,.027,.024],[.095,.083,-.054,.043]),
 f('hero_a12','Marshal Monument · actual native hero posture',[-.087,.052,.021,.017],[.068,.045,-.023,.022],[.123,-.108,.064,.046]),
 f('atgm_squad','Compact specialist · deliberate upper-body economy',[.049,-.044,.028,.021],[.110,.052,-.032,.027],[.091,-.091,.062,.043]),
 f('rail_sniper','Glass Compass · minimalist controlled posture',[.073,.031,-.018,.012],[.090,-.038,.020,.012],[.052,.074,-.031,.017]),
 f('de_aa_squad','Steady specialist · small modern adjustments',[.029,-.049,.021,.016],[.105,.044,.028,.021],[.073,-.082,.047,.033]),
 f('rail_lance_inf','Tall future infantry · clean stable silhouette',[-.031,.046,-.024,.017],[.108,-.052,.031,.024],[.080,.094,-.055,.032]),
 f('phase_sniper','Phase Stillness · quiet centered body',[.061,-.022,.013,.010],[.084,.025,-.017,.011],[.045,-.053,.027,.014]),
 h('scout_rider','Alert light rider · agile seat',[.026,.064,-.035,.012],[.091,-.056,.029,.016],[.047,.068,-.045,.023]),
 h('cataphract','Armored rider · heavy collected shoulders',[-.048,-.040,.021,.024],[.048,.031,-.023,.024],[.081,-.069,.049,.039]),
 h('bastion_knight','Knight · tall planted mounted balance',[-.069,.057,-.024,.017],[.055,-.040,.026,.022],[.086,.092,-.056,.037]),
 h('cuirassier','Rider · proud compact carriage',[-.041,-.056,-.029,.017],[.064,.044,.024,.019],[.075,-.087,.052,.034]),
 h('horse_archer','Lithe bow rider · elastic shoulder balance',[.031,.083,.039,.009],[.078,-.069,.037,.014],[.050,.099,-.064,.023]),
 h('dragoon','Collected mobile rider · steady carried form',[.019,-.051,.025,.017],[.065,.048,-.023,.021],[.065,-.076,.054,.031]),
 h('hero_a5','Consul’s Cadence · tall controlled Roman seat',[-.081,.062,-.021,.012],[.040,-.036,.021,.017],[.078,.091,-.058,.031]),
 h('hero_a6','Crowned Sweep · majestic armored rider',[-.073,-.065,.027,.021],[.047,.042,-.026,.024],[.094,-.103,.065,.044]),
 h('hero_a8','Emperor’s Measure · economical compact seat',[-.052,.046,.019,.010],[.038,-.027,.017,.015],[.063,.074,-.042,.029]),
 h('merc_desert_raider','Desert rider · forward agile silhouette',[.042,-.075,-.035,.012],[.089,.067,.033,.018],[.059,-.091,.061,.030]),
 ...CONVENTIONAL_PRESENCE,
].map(r=>[r.id,r])));
export const PRESENCE_ATTRIBUTES=['instancePresence'] as const;
/** WebGL2 guarantees only 16 attributes. Three local coefficient bytes
 * share each exact float32 integer: [-.2,.2] in .002 steps, max error .001.
 * No per-frame data and no program-specific 3-attribute overflow. */
export function packPresence(r:NonMachinePresence):Float32Array{
 const b=(v:number)=>Math.round(v*500)+128;return new Float32Array([0,1,2,3].map(i=>b(r.idle[i]!)+256*b(r.gait[i]!)+65536*b(r.action[i]!)));
}
export function decodePackedPresence(p:ArrayLike<number>):{idle:Channels;gait:Channels;action:Channels}{
 const row=(factor:number)=>[0,1,2,3].map(i=>(Math.floor(p[i]!/factor)%256-128)/500) as unknown as Channels;return {idle:row(1),gait:row(256),action:row(65536)};
}
/** Exact float32 coefficient arithmetic of packed shader's GLSL .002 multiply.
 * Predecode once per archetype for the shared program uniform path. */
export function quantizedPresence(r:NonMachinePresence):readonly [Channels,Channels,Channels]{
 const q=decodePackedPresence(packPresence(r));
 const vec=(v:Channels)=>v.map(n=>Math.fround(Math.round(n*500)*Math.fround(.002))) as unknown as Channels;
 return [vec(q.idle),vec(q.gait),vec(q.action)];
}
export const PRESENCE_DIVISOR=1<<20;
export const PRESENCE_RIG_KIND={foot:0,horse:1,rolling:3,vessel:4,air:5} as const;
export function validPresence(r:NonMachinePresence):boolean{
 return !!r.id&&!!r.character&&(['foot','horse','rolling','vessel','air'].includes(r.body))&&[r.idle,r.gait,r.action].every(c=>c.length===4&&c.every(v=>Number.isFinite(v)&&Math.abs(v)<=.2))&&r.idle[3]>=0&&r.gait[3]>=0&&r.action[3]>=0;
}

/** Test/diagnostic oracle for the shader's local four body channels. This runs
 * nowhere in production frame scheduling; the GPU evaluates static data. */
export function samplePresence(r:NonMachinePresence,stride:number,clearance:number,breath:number,gesture:number,hit=0,fallen=false):Channels{
 if(fallen||hit!==0||gesture>=.62)return [0,0,0,0];
 const clamp=(n:number)=>Math.max(0,Math.min(1,n)),smooth=(a:number,b:number,n:number)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
 const gait=Math.min(1,Math.abs(stride)+Math.abs(clearance)),quiet=1-smooth(.025,.25,Math.abs(gesture)),rested=(1-gait)*quiet,travel=gait*quiet;
 const prep=clamp(-gesture),ready=gesture<0?4*prep*(1-prep):0,action=Math.max(0,gesture),u=clamp(action/.62),returning=action>0&&action<.62?4*u*(1-u):0;
 return [rested*r.idle[0]*(.62+.38*breath)+travel*r.gait[0]+ready*r.action[0],rested*r.idle[1]*breath**3+quiet*r.gait[1]*stride+ready*r.action[1],rested*r.idle[2]*breath+quiet*r.gait[2]*clearance+returning*r.action[2],rested*r.idle[3]*(.5+.5*breath)+quiet*r.gait[3]*Math.abs(clearance)+returning*r.action[3]];
}
