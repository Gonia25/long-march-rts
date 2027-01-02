/** Original non-musical diffuse city atmospheres. No dialogue, fictional
 * battle, specific machinery action, or additional individual job event
 * is implied. Audible only beneath genuine visible recent native work. */
export type CityColor="hearth"|"courtyard"|"workshop"|"future";
export const CITY_COLORS:readonly CityColor[]=["hearth","courtyard","workshop","future"];
export const CITY_RATE=22050;
export const CITY_SECONDS=8;
const TAU=Math.PI*2;
const smooth=(x:number)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export function renderCityColor(kind:CityColor):Float32Array {
 const n=CITY_RATE*CITY_SECONDS,a=new Float32Array(n);
 let seed=kind==="hearth"?81723:kind==="courtyard"?28631:kind==="workshop"?12375:51973;
 let low=0,mid=0,high=0,peak=0,dc=0;
 for(let i=0;i<n;i++){
  const t=i/CITY_RATE;seed=(Math.imul(seed,1664525)+1013904223)|0;
  const noise=seed/2147483648;low+=.012*(noise-low);mid+=.087*(noise-mid);high+=.41*(noise-high);
  const air=noise-high,dust=mid-low*.7,undulation=.70+.18*Math.sin(TAU*.375*t)+.12*Math.sin(TAU*.625*t+1.4);
  let v=0;
  switch(kind){
   case "hearth":v=(.62*low+.32*dust+.12*air)*undulation+.17*dust*(.5+.5*Math.sin(TAU*1.25*t))**2;break;
   case "courtyard":v=(.43*low+.51*dust+.12*air)*undulation+.12*low*Math.sin(TAU*1.625*t+1.3);break;
   case "workshop":v=(.74*low+.28*dust+.09*air)*undulation+.07*Math.sin(TAU*58*t)*(.68+.32*Math.sin(TAU*.375*t));break;
   case "future":v=(.49*low+.38*dust+.15*air)*undulation+.06*Math.sin(TAU*82*t)*(.75+.25*Math.sin(TAU*.625*t))+.025*Math.sin(TAU*123*t);break;
  }
  dc+=.003*(v-dc);v=Math.tanh((v-dc)*1.3)*smooth(i/700)*smooth((n-1-i)/700);a[i]=v;peak=Math.max(peak,Math.abs(v));
 }
 const gain=peak>.0001?Math.min(2.4,.63/peak):1;
 for(let i=0;i<n;i++)a[i]!*=gain;
 return a;
}
