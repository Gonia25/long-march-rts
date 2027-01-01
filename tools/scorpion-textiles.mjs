/**
 * The royal workshop. One authored albedo sheet for all distances, including
 * the gilt thread scorpion, a linen underdress, faience, river and reed bands.
 * A seeded weave modulates the dyes before downsampling. All artwork is local.
 */
import sharp from "sharp";
import { paintBeard } from "./scorpion-face.mjs";

export const panels = {
  train:[6,6,436,562], shoulder:[456,6,316,350], fall:[786,6,230,384],
  gorget:[456,370,316,322], linen:[6,584,436,354], belt:[456,706,316,112],
  metal:[456,832,316,106], crown:[786,404,230,256], hide:[786,674,230,210],
  plain:[1013,925,8,8],
};
export function uvFor(tile,u=.5,v=.5) {
  const [x,y,w,h]=panels[tile];
  return [(x+2+(w-4)*u)/1024,(y+2+(h-4)*v)/1024];
}

const gold = "url(#gold)", dark="#481e15", gleam="#ffdfa0";
const weave = [];
function ink(line) { weave.push(line); }
function rect(x,y,w,h,color) {
  ink(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`);
}
function line(p,c,w) {
  ink(`<path d="${p}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`);
}
function shape(p,c,edge=dark,w=2) {
  ink(`<path d="${p}" fill="${c}" stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"/>`);
}
function oval(x,y,rx,ry,c,edge="none",w=1){
  ink(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" stroke="${edge}" stroke-width="${w}"/>`);
}
function grad(name,colors,radial=false) {
  const stops=colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join("");
  ink(radial ? `<radialGradient id="${name}" cx="31%" cy="23%" r="80%">${stops}</radialGradient>`
    : `<linearGradient id="${name}" x2="1" y2=".38">${stops}</linearGradient>`);
}
function thread(d,w) {
  line(d,dark,w+4); line(d,"#b86327",w); line(d,"#ffcb68",w*.64);
  ink('<g transform="translate(-.8 -1)">');line(d,"#ffe6a5",w*.18);ink('</g>');
}
function edge(x0,y0,x1,y1,n) {
  thread(`M${x0} ${y0} L${x1} ${y1}`,9);
  for(let i=0;i<n;i++) {
    const t=(i+.5)/n;
    oval(x0*(1-t)+x1*t,y0*(1-t)+y1*t,2.6,2.6,"url(#bronze)",dark,.7);
  }
}
// One transform for the woven scorpion and its raised shell stitches.
export const shoulderSeal={u:.55,v:.568,sx:.549,sy:.806,tilt:-200};
function scorpion(x,y,s,tilt,sy=s) {
  ink(`<g transform="translate(${x} ${y}) scale(${s} ${sy}) rotate(${tilt})">`);
  // Paired claws and jointed legs straddle two rows of raised chitin plates.
  for(const side of [-1,1]) {
    ink(`<g transform="scale(${side} 1)">`);
    for (let i=0;i<4;i++) {
      const a=i*15;
      thread(`M14 ${a-26} L40 ${a-36+i*4} L${68-i*3} ${a-28+i*7} l8 ${9+i*2}`,5-i*.35);
      oval(40,a-36+i*4,4,4,"url(#bronze)");
    }
    thread("M12 -41 Q46 -36 64 -64 L76 -83",11);
    oval(54,-57,8,7,"url(#bronze)",dark,1);
    shape("M71 -70 C38 -83 40 -109 66 -123 Q53 -100 73 -99 Q85 -102 81 -136 C103 -114 105 -84 71 -70Z",gold);
    line("M70 -76 Q96 -85 86 -118",gleam,3);
    line("M52 -92 Q51 -107 60 -112",gleam,2);
    ink('</g>');
  }
  const tail=[[0,29,13],[5,47,13],[19,64,12],[39,75,12],[59,92,11],[55,112,11],[33,125,10],[8,126,9],[-15,121,9],[-37,113,9],[-52,97,8]];
  thread("M0 27 C-2 75 78 66 54 115 C26 139 -54 128 -55 88",10);
  for(const [a,b,r] of tail)oval(a,b,r,r*1.05,"url(#bronze)",dark,1.5);
  shape("M-57 97 C-84 69 -53 50 -31 72 Q-54 67 -51 82 L-44 91Z",gold);
  shape("M-21 -35 Q-27 -63 0 -72 Q27 -63 21 -35 L13 36 L-13 36Z",gold);
  for(let i=0;i<6;i++){
    const v=-40+i*12,w=16+8*Math.sin(i*.67);
    shape(`M${-w} ${v} Q0 ${v-6} ${w} ${v} l-2 8 L0 ${v+15} L${-w+2} ${v+8}Z`,gold,dark,1.5);
    line(`M${-w+3} ${v+2} L0 ${v+6} L${w-3} ${v+2}`,gleam,1.6);
  }
  for(const a of [-7,7])oval(a,-55,3,4,"url(#stone)",dark,1);
  ink('</g>');
}
function river(w,y,h) {
  rect(0,y,w,h,"#374262");
  for (const l of [0,h]) thread(`M0 ${y+l}H${w}`,5);
  for(let i=0;i<2;i++) {
    const count=w<200?3:9;
    const pitch=w/count;
    let d=`M0 ${y+h*(.52+i*.27)}`;
    for(let k=0;k<count;k++)d+=`q${pitch*.25} ${-.235*h} ${pitch*.5} 0t${pitch*.5} 0`;
    line(d,"#dcb583",5.5);
  }
}
function fringe(w,y,h) {
  rect(0,y,w,h,"#c79655");
  for(let i=0;i<w;i+=5){
    rect(i,y,3,h,"#745032");
    line(`M${i+1} ${y}l2 ${h}`,i%3?"#edc583":"#ac7845",1.8);
  }
}
function panel(name,base,painter) {
  const [x,y,w,h]=panels[name];
  ink(`<svg x="${x}" y="${y}" width="${w}" height="${h}" overflow="hidden">`);
  rect(0,0,w,h,base); painter(w,h);ink("</svg>");
}
function embroider(w,h){
  for(let x=-60;x<w+50;x+=44)for(let y=0;y<h;y+=53){
    line(`M${x} ${y}l22 26.5 -22 26.5 -22 -26.5Z`,"#77312b",1.1);
    shape(`M${x} ${y+18}l5 9 -5 9 -5 -9Z`,"#7f3527","#6f2920",.8);
  }
  edge(9,0,9,h,35);edge(w-9,0,w-9,h,35);
  line(`M20 0V${h}M${w-20} 0V${h}`,"#f6b965",2);
}
function sheet() {
  weave.length=0;
  ink('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>');
  grad("gold",["#794320","#d18946","#c67638","#e49951","#945322"]);
  grad("bronze",["#fff2c0","#fbc179","#b55f24","#6c351f"],true);
  grad("stone",["#d3e4d4","#639994","#255558","#101c31"],true);
  grad("shell",["#fff0c4","#ecd7a9","#b28b65","#583822"],true);
  grad("lapis",["#92a6be","#415481","#1c2943","#090f1d"],true);
  grad("madder",["#512422","#90332c","#662422","#702626","#431b1a"]);
  ink("</defs>");rect(0,0,1024,1024,"#fff");
  panel("train","url(#madder)",(w,h)=>{
    embroider(w,h);
    // Reed-and-river selvedge shared with the outer turn of the cloak.
    rect(41,0,9,h-108,"#29283a");
    for(const x of [41,50])line(`M${x} 1V${h-110}`,"#dda75f",1.25);
    for(let y=3;y<h-128;y+=18){
      shape(`M45 ${y}l3.6 8 -3.6 8 -3.6 -8Z`,"#a67145","#e9b874",.75);
      oval(45,y+8,1.2,3.7,"#343c58");
    }
    scorpion(w*.5,h*.415,1.11,3);
    river(w,h-112,57);fringe(w,h-48,48);
  });
  panel("shoulder","url(#madder)",(w,h)=>{
    const {u,v,sx,sy,tilt}=shoulderSeal;
    embroider(w,h);scorpion(w*u,h*v,sx,tilt,sy);
    ink('<svg width="121" height="350" overflow="hidden">');
    river(w*.39,h-83,49);fringe(w*.39,h-33,33);
    ink('</svg>');
    edge(0,h-9,w,h-9,23);
  });
  panel("fall","#324368",(w,h)=>{
    // Straight selvedges, four shallow woven Nile waves and a split tassel.
    for(let j=0;j<13;j++)rect(31+j*14,0,4,328,"#303e60");
    for(let j=0;j<4;j++) {
      const y=94+j*39;
      const d=`M35 ${y}q19 13 40 0t40 0t40 0t40 0`;
      line(d,"#583825",13);
      line(d,"#d59e5d",12);
      line(d,"#f0cc91",5);
    }
    for(const x of [12,w-12])edge(x,0,x,335,44);
    for(const x of [4,26,w-4,w-26])line(`M${x} 0V334`,"#efbf83",4);
    for(const x of [69,115,161]){
      line(`M${x} 0V80M${x} 250V303`,"#c59b66",6);
      oval(x,250,3,5,"#f8dba4");
    }
    for(const y of [311,317,334,357])line(`M0 ${y}H${w}`,"#edb76e",3);
    fringe(w,318,15);fringe(w,361,23);
  });
  panel("gorget","#3d2926",(w,h)=>{
    for(let i=0;i<9;i++){
      const row=["bronze","stone","bronze","lapis","shell","lapis","bronze","stone","bronze"][i];
      for(let a=-1;a<12;a++) {
        const x=(a+.55)*w/12,y=(i+.55)*h/9;
        oval(x,y,w/23,h/18.5,"url(#"+row+")","#2d1917",2);
      }
    }
  });
  panel("linen","#f3ddbb",(w,h)=>{
    for(let j=0;j<=w;j+=18){
      rect(j,0,2,h,"#d0b590");rect(j+2,0,3,h,"#efdbb4");
    }
    rect(0,h-36,w,32,"#252c47");
    for(const y of [h-38,h-30,h-13,h-5])thread(`M0 ${y}H${w}`,3);
    for(let i=0;i<w;i+=16)shape(`M${i} ${h-27}l5 6 -5 6 -5 -6Z`,"#eab775",dark,1);
  });
  panel("belt","#48261a",(w,h)=>{
    for(let i=0;i<w;i+=12) {
      rect(i,15,10,82,"#253254");
      rect(i+1,18,3,76,"#40537c");
      for(const y of [26,56,86])oval(i+5.5,y,2,3,"#a38961");
      line(`M${i+10} 16V94`,"#db9345",2);
      line(`M${i+9} 17V92`,"#fbd081",1);
    }
    for(const y of [9,103])thread(`M0 ${y}H${w}`,8);
  });
  panel("metal","url(#gold)",(w,h)=>{
    for(let x=0;x<=w;x+=16) {
      line(`M${x} 25v56`,"#ac612d",1);
      oval(x+8,h/2,2,4,"url(#bronze)");
    }
    for(const y of [9,22,88,99])line(`M0 ${y}H${w}`,"#ffd186",3);
  });
  panel("crown","#ead5ae",(w,h)=>{
    for(let y=2;y<h;y+=8) {
      rect(0,y,w,1.7,"#c4ab8c");rect(0,y+2,w,1.6,"#fff0d3");
      for(let i=0;i<w;i+=6)line(`M${i} ${y+2}l1 4`,"#c7aa81",.95);
    }
    for(const x of [4,16,w-16,w-4])line(`M${x} 0V${h}`,"#a77443",1.5);
  });
  panel("hide","#ebceae",(w,h)=>{
    for(let i=0;i<h;i+=19) {
      line(`M-10 ${i}L${w+10} ${i+9}`,"#af8050",1.4);
      line(`M-10 ${i-1}L${w+10} ${i+8}`,"#ffefd1",1.3);
    }
  });
  ink("</svg>");
  return Buffer.from(weave.join(""));
}
export async function weaveSheet() {
  let seed=0x53434f52;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pixels=await sharp(sheet()).removeAlpha().raw().toBuffer();
  for(const [tile,[x,y,w,h]] of Object.entries(panels)){
    if(tile==="plain")continue;
    const amplitude=tile==="metal"?.34:tile==="crown"?.67:.91;
    for(let j=y;j<y+h;j++){
      const yarn=(random()-.5)*.089;
      for(let i=x;i<x+w;i++) {
        const ink=1+amplitude*(yarn+.048*Math.sin(i*2+j*.13)+.054*Math.cos(j*2.32+i*.04)+.185*(random()-.5));
        const offset=(j*1024+i)*3;
        for(let k=0;k<3;k++)pixels[offset+k]=Math.min(255,pixels[offset+k]*ink);
      }
    }
    // Bleed the last warp across each margin to keep the lower mips clean.
    for(let j=-5;j<h+5;j++)for(let i=-5;i<w+5;i++){
      if(i>=0&&j>=0&&i<w&&j<h)continue;
      const a=3*((y+j)*1024+x+i);
      const b=3*((y+Math.min(h-1,Math.max(j,0)))*1024+x+Math.min(w-1,Math.max(i,0)));
      for(let k=0;k<3;k++)pixels[a+k]=pixels[b+k];
    }
  }
  paintBeard(pixels);
  return sharp(pixels,{raw:{width:1024,height:1024,channels:3}}).jpeg({quality:83,chromaSubsampling:"4:4:4"}).toBuffer();
}
