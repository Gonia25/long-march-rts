/** Original fictional cinematic effects only. Every clip is one native
 * presentation event, not a series of extra damage events, launch behavior,
 * real weapon acoustics, or a new sound-driven gameplay mechanic. */
export type SpectacleArt="silo"|"stealth-contact"|"orbital-contact"|"solar"|"stealth-release"|"orbital-release"|"harbinger-cast";
export const SPECTACLE_SECONDS:Readonly<Record<SpectacleArt,number>>={
 silo:4.85,"stealth-contact":3.10,"orbital-contact":4.45,solar:3.65,
 "stealth-release":.44,"orbital-release":.60,"harbinger-cast":.62,
};
export const SPECTACLE_RATE=22050;
const TAU=Math.PI*2;
const smooth=(x:number)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const exp=(t:number,d:number)=>Math.exp(-t*d);
function osc(t:number,f:number,p=0):number{return Math.sin(TAU*f*t+p);}
function bend(t:number,start:number,end:number,speed:number):number{
 return Math.sin(TAU*(end*t+(start-end)*(1-Math.exp(-speed*t))/speed));
}
function rnd(seed:number):number {return (Math.imul(seed,1664525)+1013904223)|0;}
function code(key:SpectacleArt,variant:number):number{let h=2166136261;for(const c of key+variant)h=Math.imul(h^c.charCodeAt(0),16777619);return h|0;}
export function renderSpectacle(key:SpectacleArt,variant:number):Float32Array {
 const duration=SPECTACLE_SECONDS[key],n=Math.round(duration*SPECTACLE_RATE),result=new Float32Array(n);
 const color=1+(variant-1)*.025;
 let seed=code(key,variant),low=0,medium=0,high=0,dc=0,peak=0;
 for(let i=0;i<n;i++){
  const t=i/SPECTACLE_RATE,u=i/(n-1);
  seed=rnd(seed);const noise=seed/2147483648;
  low+=.023*(noise-low);medium+=.115*(noise-medium);high+=.48*(noise-high);
  const air=noise-high,dust=medium-low*.45;
  // A single onset plus continuous authored atmosphere; the contour is
  // ornamental motion and recovery, never a repeated gameplay contact.
  const body=smooth(t/.028)*exp(t,4.6);
  const tail=smooth(t/.16)*exp(t,1.05)*smooth((duration-t)/.8);
  const shimmer=(.52+.48*osc(t,2.1,variant))*smooth(t/.21)*exp(t,1.35);
  const pitch=t*color;
  let v=0;
  switch(key){
   case "silo":{
    const shock=(.67*bend(pitch,97,32,8)+.38*low)*body;
    const roar=(.68*low+.48*dust+.14*air)*(.80+.20*osc(t,3.8))*tail;
    const pressure=(.30*osc(pitch,53)+.17*osc(pitch,79,.7))*smooth(t/.07)*exp(t,1.32);
    const crack=(.54*air+.41*dust)*smooth(t/.008)*exp(t,17.5);
    const smoke=(.42*dust+.19*air)*smooth((t-.55)/.54)*exp(t,.77)*smooth((duration-t)/1.1);
    v=shock+roar+pressure+crack+smoke;break;
   }
   case "stealth-contact":{
    const lowDrop=.58*bend(pitch,133,44,12)*smooth(t/.012)*exp(t,8.5);
    const grit=(.70*dust+.22*air+.43*low)*smooth(t/.055)*exp(t,2.5);
    const muted=(.32*osc(pitch,84)+.14*osc(pitch,126))*body;
    const powder=(.50*low+.52*dust)*tail*(.62+.38*osc(t,4.6));
    v=lowDrop+grit+muted+powder;break;
   }
   case "orbital-contact":{
    const ring=(.31*bend(pitch,584,149,2.4)+.22*bend(pitch,894,236,4.8)+.12*osc(pitch,352))*smooth(t/.025)*exp(t,2.0);
    const impact=(.53*bend(pitch,152,45,11)+.34*low)*body;
    const radiant=(.26*osc(pitch,211)+.19*osc(pitch,317,1.7)+.13*osc(pitch,426))*tail;
    const filaments=(.47*dust+.27*air)*shimmer;
    const haze=(.45*low+.40*dust)*tail*smooth(t/.62);
    v=ring+impact+radiant+filaments+haze;break;
   }
   case "solar":{
    const corona=(.28*bend(pitch,282,181,.83)+.18*bend(pitch,459,307,1.42)+.12*osc(pitch,563))*smooth(t/.10)*exp(t,.88);
    const flame=(.47*dust+.33*air+.27*low)*smooth(t/.024)*exp(t,1.2)*(.73+.27*osc(t,9.3));
    const flare=(.43*bend(pitch,191,65,6)+.17*low)*body;
    const light=(.17*osc(pitch,665)+.12*osc(pitch,997,.4))*shimmer;
    v=corona+flame+flare+light;break;
   }
   case "stealth-release":
    v=(.58*dust+.36*low+.12*air)*Math.sin(Math.PI*u)**1.25+.28*bend(pitch,114,52,10)*smooth(t/.016)*exp(t,9);break;
   case "orbital-release":
    v=(.31*bend(pitch,231,492,5)+.22*bend(pitch,459,860,7)+.26*dust+.19*low)*Math.sin(Math.PI*u)**1.3;break;
   case "harbinger-cast":
    v=(.30*bend(pitch,81,186,3)+.19*bend(pitch,162,362,4)+.25*dust+.26*low+.10*air)*Math.sin(Math.PI*u)**1.28;break;
  }
  dc+=.0025*(v-dc);v=Math.tanh((v-dc)*.81)*smooth(i/48)*smooth((n-1-i)/Math.min(n*.15,3400));
  result[i]=v;peak=Math.max(peak,Math.abs(v));
 }
 const gain=peak>.0001?Math.min(2.5,.78/peak):1;
 for(let i=0;i<n;i++)result[i]!*=gain;
 return result;
}
