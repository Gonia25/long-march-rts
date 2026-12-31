/** Original seamless hand-rubbed walnut for the in-game rails. */
import sharp from "sharp";
const w=512,h=192,data=Buffer.alloc(w*h*3),tau=Math.PI*2;
let seed=703;
function random() {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
const knots=Array.from({length:5},()=>[random(),random(),.04+random()*.06,.024+.034*random()]);
const fibers=Array.from({length:24},(_,i)=>[Math.round(random()*2+i*3),random(),random()*.07,Math.floor(random()*4)+1]);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,p=u*tau;
  let t=v+.017*Math.sin(p+v*tau*2)+.003*Math.cos(4*p-5*v*tau)+Math.sin(p*7+v*tau)*.0008;
  let tone=0;
  for(const [a,b,s,r] of knots){
    const dx=u-a-Math.round(u-a),dy=v-b-Math.round(v-b);
    const d=(dx/s)**2+(dy/r)**2;
    if(d>22)continue;
    t-=dy*.52*Math.exp(-d*.2);
    tone+=Math.exp(-d*.49)*(-.34+.3*Math.sin(d*3.1));
  }
  for(const [n,phase,bend,freq] of fibers)tone+=Math.cos(tau*(n*t+phase)+bend*Math.sin(freq*p))*0.027;
  const cut=Math.sin(t*tau*51+Math.sin(7*t*tau)+.45*Math.sin(p*5));
  const i=(y*w+x)*3;
  const intensity=Math.max(.31,1+tone+cut*.06+(random()-.5)*.164-(cut>.945?.07:0));
  data[i]=Math.round(98*intensity);
  data[i+1]=Math.round(62*intensity);
  data[i+2]=Math.round(34*intensity);
}
await sharp(data,{raw:{width:w,height:h,channels:3}}).webp({quality:89}).toFile("public/assets/age1/rail.webp");
