// The same frontal facial projection is used on both casts. Draw it once
// in atlas space. The mesh supplies complexion, age, beard and radial normals.
// Coordinates span 178 × 151 mm on a 56-texel portrait, brow towards +Y.
const fall=(x:number)=>Math.exp(-x*x);
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
export function faceRelief(x:number,y:number):number {
  const u=Math.abs(x-27.5), e=u-10.85;
  const hollow=fall((u-21)/4)*fall((y-21)/6);
  const cheek=fall((u-16)/6)*fall((y-28)/4.2);
  const eye=fall(e/7.1)*fall((y-35.1)/4.65);
  const nose=fall(u/2.1)*fall((y-30)/10);
  const brow=fall((y-42)/2.4)*fall(e/9.3);
  const furrow=fall((u-6.2+(y-20)*.4)/1.2)*fall((y-17)/5);
  let light=182+19*cheek+28*nose+13*brow-23*hollow-65*eye-17*furrow;
  light-=41*clamp((u-18)/9)+31*clamp((y-47)/9)+51*clamp((7+.14*u-y)/6);
  // Nose wings, nostrils, lifted tip, and the two ridges of the philtrum.
  light-=28*fall((u-4.7)/1.75)*fall((y-27)/7.6);
  light-=58*fall((y-20.7-.105*u)/1.14)*fall(u/5.9);
  light-=79*fall((u-3.9)/1.65)*fall((y-21.8)/.91);
  light+=17*fall((y-24.5)/1.31)*fall(u/2.92);
  light-=21*fall(u/1.11)*fall((y-17)/3.1);
  const seam=12.1+.66*fall((u-2.6)/2.1)-.004*u*u;
  light-=fall(u/7.23)*(107*fall((y-seam)/.95)+26*fall((y-seam-1.05)/1.15));
  light+=fall(u/4.9)*(19*fall((y-10.4)/.83)-26*fall((y-8.44)/1.32));
  light-=39*fall((u-8.12)/1.1)*fall((y-11.8)/1.17);
  // Almond lids sink into their sockets. Leave a fine upper lash line
  // and one small reflection offset consistently on both irises.
  const axis=y-34.89-.074*e;
  const r=2.17-.056*e*e;
  if(r>0) {
    if(axis>-.72*r && axis<r) {
      const iris=Math.hypot(e,axis);
      light=iris>2.43 ? 179-2.8*Math.abs(e) : iris<1.64?21:50-3.3*axis;
      if(Math.abs(e+.64*Math.sign(x-27.5))<.49 && Math.abs(axis-.69)<.56)light=158;
    }
    light-=66*fall((axis-r)/.91)+19*fall((axis+r+.99)/.87);
  }
  const arch=40.07+.118*e-.024*e*e;
  const line=clamp((u-2)/3)*clamp((21-u)/5.9);
  light-=133*line*fall((y-arch)/(1.54+.59*clamp(-e/7)));
  light-=14*fall((u-3)/1.1)*fall((y-43)/3.33);
  return Math.min(232,Math.max(19,light));
}
