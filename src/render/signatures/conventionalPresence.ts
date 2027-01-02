import type {Channels,NonMachinePresence} from './nonmachinePresence';
/** Remaining native conventional chassis from the user's exact V1/V2 atlas.
 * These are aesthetic hull/suspension/airframe balance only, never actual
 * travel, targeting, depth, flight, weapon operation, or passenger behavior. */
const q=(id:string,character:string,body:'rolling'|'vessel'|'air',idle:Channels,gait:Channels,action:Channels):NonMachinePresence=>({id,character,body,idle,gait,action});
// No yaw change: the existing native heading and actual progress stay true.
// Local pitch/roll, tiny suspension/buoyancy, or weighty recovery varies by
// the existing authored scale, not a generic rescaled robot gesture.
export const CONVENTIONAL_PRESENCE:readonly NonMachinePresence[]=Object.freeze([
 q('copper_war_cart','Axle Bow · sprung ancient carriage','rolling',[.006,0,.009,.003],[.034,0,.045,.021],[.075,.034,.048,.036]),
 q('battering_ram','Low Pendulum · broad low grounded assembly','rolling',[.003,0,.004,.002],[.018,0,.025,.026],[.086,.026,.037,.048]),
 q('siege_breacher_wagon','Oak Hull Wave · heavy wooden wagon balance','rolling',[.004,0,.007,.003],[.027,0,.031,.029],[.092,.036,.048,.058]),
 q('landship_tank','Foundry Crawl Settle · weighty boxed silhouette','rolling',[.002,0,.003,.001],[.016,0,.018,.030],[.088,.025,.039,.061]),
 q('heavy_he_tank','Basalt Compression · broad slow settle','rolling',[.002,0,.004,.001],[.017,0,.019,.032],[.095,.030,.044,.065]),
 q('recon_jeep','Pocket Suspension · tiny quick local body dip','rolling',[.006,0,.006,.003],[.046,0,.047,.018],[.054,.031,.041,.026]),
 q('armored_car','Scout Chassis Twitch · crisp compact sprung frame','rolling',[.004,0,.005,.002],[.037,0,.041,.024],[.063,.028,.045,.033]),
 q('medium_ap_tank','Compact Tread Settle · responsive medium mass','rolling',[.003,0,.004,.001],[.024,0,.026,.025],[.071,.029,.040,.045]),
 q('main_battle_tank','Steel Rectitude · confident contained mass','rolling',[.002,0,.003,.002],[.021,0,.021,.027],[.077,.025,.037,.051]),
 q('recon_gun_truck','Roadster Bounce · lively light half-frame','rolling',[.005,0,.007,.003],[.040,0,.049,.021],[.056,.035,.047,.030]),
 q('torsion_catapult','Cedar Elastic · stowed tall-frame weight','rolling',[.005,0,.006,.002],[.029,0,.022,.026],[.096,.037,.049,.051]),
 q('trebuchet','Pendulum Return · tall heavy frame poised','rolling',[.004,0,.004,.002],[.022,0,.019,.029],[.108,.029,.046,.069]),
 q('field_cannon','Foundry Tilt · carried iron mass','rolling',[.004,0,.007,.002],[.029,0,.033,.025],[.087,.038,.051,.056]),
 q('heavy_howitzer','Anvil Carriage Dip · broad settled weight','rolling',[.002,0,.004,.001],[.019,0,.023,.031],[.105,.030,.046,.071]),
 q('rocket_artillery','Wide Chassis Ripple · broad composed carrier','rolling',[.003,0,.005,.002],[.026,0,.028,.028],[.084,.033,.052,.059]),
 q('gatling_team','Workshop Weight · supported team assembly','rolling',[.004,0,.006,.003],[.033,0,.036,.021],[.074,.039,.050,.043]),
 q('mobile_flak','Halftrack Spring · contained brisk settling','rolling',[.004,0,.005,.002],[.031,0,.037,.022],[.070,.032,.045,.040]),
 q('mobile_sam','Tall Chassis Bow · deliberate level return','rolling',[.003,0,.004,.002],[.025,0,.026,.028],[.093,.027,.039,.059]),
 q('fishing_raft','Reed Lift · small wooden buoyancy','vessel',[.023,0,.031,.005],[.032,0,.044,.008],[.049,.030,.038,.015]),
 q('fishing_boat','Harbor Scoop · compact buoyant timber hull','vessel',[.019,0,.026,.005],[.025,0,.038,.007],[.055,.026,.039,.019]),
 q('steam_trawler','Deck Work Dip · compact working hull','vessel',[.014,0,.022,.004],[.022,0,.030,.008],[.043,.022,.032,.018]),
 q('river_galley','River Bow Dip · narrow energetic glide','vessel',[.017,0,.024,.004],[.027,0,.035,.006],[.046,.027,.036,.013]),
 q('war_trireme','Oar Rhythm Pause · lively rowing hull','vessel',[.014,0,.021,.004],[.023,0,.033,.006],[.040,.026,.035,.012]),
 q('frigate','Keel Courtesy · slender graceful escort','vessel',[.012,0,.019,.003],[.021,0,.028,.005],[.036,.022,.028,.013]),
 q('gunboat_destroyer','Escort Bow Stitch · compact precise hull','vessel',[.008,0,.012,.003],[.015,0,.021,.004],[.034,.018,.024,.012]),
 q('missile_destroyer','Sea-Glass Level · long angular balanced hull','vessel',[.006,0,.010,.002],[.013,0,.017,.004],[.028,.018,.023,.011]),
 q('heavy_quadrireme','Capital Roll · broad heavy deck','vessel',[.011,0,.019,.004],[.017,0,.025,.007],[.037,.025,.032,.016]),
 q('war_galleon','Sailcloth Roll · dignified broad sailing shape','vessel',[.012,0,.021,.004],[.018,0,.027,.006],[.039,.023,.034,.015]),
 q('ironclad','Iron Hull Nod · low massive steel hull','vessel',[.006,0,.010,.002],[.011,0,.015,.004],[.029,.017,.022,.011]),
 q('dreadnought_bb','Harbor Monument · contained heavy hull','vessel',[.004,0,.007,.002],[.009,0,.012,.003],[.025,.014,.019,.010]),
 q('attack_sub','Deep Hull Breathe · low distinct visible shape','vessel',[.003,0,.004,.001],[.007,0,.009,.002],[.018,.010,.012,.006]),
 q('nuclear_sub','Abyssal Leveling · sleek deliberate visibility','vessel',[.002,0,.003,.001],[.006,0,.007,.002],[.015,.009,.011,.005]),
 q('fleet_carrier','Floating Platform Settle · broad deck stability','vessel',[.005,0,.008,.002],[.008,0,.012,.003],[.023,.014,.018,.009]),
 q('supercarrier','Afloat Plate Courtesy · massive restrained platform','vessel',[.003,0,.006,.001],[.007,0,.010,.003],[.020,.012,.016,.008]),
 q('obs_balloon','Suspended Bow · gentle buoyant assembly','air',[.014,0,.022,.003],[.017,0,.027,.006],[.030,.023,.030,.011]),
 q('biplane_fighter','Paper Wing Snap · light lively airframe','air',[.006,0,.010,.002],[.016,0,.025,.004],[.031,.020,.030,.010]),
 q('prop_interceptor','Prop-Wing Rebound · crisp compact airframe','air',[.004,0,.007,.002],[.013,0,.021,.003],[.027,.018,.026,.008]),
 q('supersonic_jet','Mach Silhouette Wave · composed sleek form','air',[.003,0,.005,.001],[.009,0,.014,.002],[.021,.014,.019,.006]),
 q('stealth_fighter','Folding Delta · restrained angular shape','air',[.002,0,.004,.001],[.007,0,.012,.002],[.019,.011,.017,.005]),
 q('biplane_bomber','Canvas Wing Sigh · broad historical airframe','air',[.007,0,.012,.002],[.017,0,.021,.004],[.034,.019,.027,.011]),
 q('dive_bomber','Broad-Wing Settle · heavy wing silhouette','air',[.005,0,.008,.002],[.014,0,.019,.003],[.031,.017,.025,.010]),
 q('stealth_bomber','Eclipse Glide · broad quiet airframe','air',[.002,0,.005,.001],[.008,0,.012,.002],[.020,.012,.018,.006]),
 q('attack_heli','Hover Counter-Sway · compact hovering body','air',[.009,0,.012,.003],[.017,0,.023,.004],[.031,.022,.027,.012]),
 q('stealth_gunship','Obscura Hover Weight · wide damped airframe','air',[.006,0,.010,.002],[.013,0,.019,.003],[.026,.018,.023,.010]),
]);

/** Test-only oracle for the bounded local body style; production shader reads
 * observed drive/phase, not this function. At native actual release and loss
 * the extra presence is zero. */
export function sampleConventionalPresence(r:NonMachinePresence,drive:number,gentle:number,nativeWave:number,gesture:number,hit=0,fallen=false):Channels{
 if(fallen||hit!==0||gesture>=.62)return [0,0,0,0];
 const clamp=(n:number)=>Math.max(0,Math.min(1,n)),t=clamp((Math.abs(gesture)-.025)/.225),quiet=1-t*t*(3-2*t),atRest=(1-drive)*quiet,moving=drive*quiet;
 const pre=clamp(-gesture),ready=gesture<0?4*pre*(1-pre):0,action=Math.max(0,gesture),u=clamp(action/.62),returning=action>0&&action<.62?4*u*(1-u):0;
 return [atRest*gentle*r.idle[0]+moving*nativeWave*r.gait[0]+ready*r.action[0],0,atRest*gentle*r.idle[2]+moving*nativeWave*r.gait[2]+ready*r.action[1]+returning*r.action[2],atRest*gentle*r.idle[3]+moving*Math.abs(nativeWave)*r.gait[3]+returning*r.action[3]];
}
