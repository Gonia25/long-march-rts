/**
 * Two small inset tiles below the secondary equipment map. The fitted
 * cast has at most two source maps. After packing, these illustrations
 * are part of the same 512² sheet as the hide, face, tool and pins.
 */
type Pen = CanvasRenderingContext2D;
const BONE="#ffe6aa", GOLD="#ffbe47", RUST="#c84925", BARK="#331d19", LAPIS="#11334e", JADE="#46c8b0";

function stroke(ctx: Pen, colour:string, width:number, ...points:number[]):void {
  ctx.strokeStyle=colour;
  ctx.lineWidth=width;
  ctx.beginPath();
  ctx.moveTo(points[0]!,points[1]!);
  for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i]!,points[i+1]!);
  ctx.stroke();
}
function lozenge(ctx:Pen,x:number,y:number,w:number,h:number,colour:string):void {
  ctx.fillStyle=colour;
  ctx.beginPath();
  ctx.moveTo(x,y-h);
  ctx.lineTo(x+w,y);
  ctx.lineTo(x,y+h);
  ctx.lineTo(x-w,y);
  ctx.closePath();
  ctx.fill();
}
function disc(ctx:Pen,x:number,y:number,r:number,colour:string):void {
  ctx.fillStyle=colour;
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fill();
}
function cloth(ctx:Pen,field:string,rim:string):void {
  ctx.fillStyle=field;
  ctx.fillRect(-10,-10,244,244);
  ctx.strokeStyle=rim;
  ctx.lineWidth=6;
  ctx.strokeRect(4,4,216,216);
  ctx.lineWidth=2;
  ctx.strokeRect(12,12,200,200);
  for(let x=15;x<212;x+=11) {
    stroke(ctx,BONE,2,x,6,x+5,11);
    stroke(ctx,BONE,2,x,212,x+5,217);
  }
  ctx.globalAlpha=.11;
  for(let x=16;x<212;x+=5)stroke(ctx,rim,1,x,14,x+1,210);
  ctx.globalAlpha=1;
}
function scorpion(ctx:Pen):void {
  cloth(ctx,LAPIS,GOLD);
  // A pair of open pincers, jointed legs and a graduated curling tail.
  for(const s of [-1,1]) {
    ctx.save();
    ctx.translate(112,0);
    ctx.scale(s,1);
    stroke(ctx,GOLD,12,12,84,38,78,56,59);
    stroke(ctx,BONE,5,16,81,39,74,54,57);
    stroke(ctx,GOLD,13,51,54,64,61,79,51,81,35);
    stroke(ctx,GOLD,10,52,54,45,38,58,27);
    lozenge(ctx,64,56,17,14,RUST);
    disc(ctx,58,32,5,BONE);
    for(let i=0;i<3;i++) {
      const y=85+i*16;
      stroke(ctx,GOLD,7,12,y,47+i*3,y+1,64+i*3,y+12);
      disc(ctx,46+i*3,y+1,4,BONE);
    }
    ctx.restore();
  }
  lozenge(ctx,112,92,29,53,GOLD);
  for(let i=0;i<4;i++) {
    const y=84+i*14;
    stroke(ctx,LAPIS,5,88,y-3,112,y+4,136,y-3);
    stroke(ctx,BONE,3,95,y-7,112,y,129,y-7);
  }
  disc(ctx,103,71,4,JADE);
  disc(ctx,121,71,4,JADE);
  const tail=[[111,139],[123,155],[143,169],[161,183],[148,195],[124,193],[98,185],[78,174],[65,157]];
  tail.forEach(([x,y],i)=>{
    const r=14-i*.61;
    disc(ctx,x!,y!,r,LAPIS);
    disc(ctx,x!,y!,r-2,GOLD);
    disc(ctx,x!-2,y!-4,3,BONE);
  });
  lozenge(ctx,64,148,11,26,RUST);
  stroke(ctx,BONE,4,62,151,64,136,77,142);
  for(let i=0;i<2;i++){
    const y=173+i*17;
    stroke(ctx,JADE,5,18,y+4,28,y-4,38,y+4,48,y-4);
  }
}
function beads(ctx:Pen,royal:boolean):void {
  cloth(ctx,royal?LAPIS:"#79351f",royal?GOLD:BONE);
  // The collar echoes the curved relief in the mesh. The broad V remains
  // intact when the field and distance cuts use fewer edge segments.
  const colours=royal?[BONE,JADE,GOLD,RUST,JADE,GOLD]:[BONE,"#d98340",JADE,BONE];
  for(let j=0;j<colours.length;j++) {
    const y=6+j*26;
    stroke(ctx,BARK,24,8,y-7,112,y+54,216,y-7);
    for(let i=0;i<=12;i++) {
      const x=12+i*16.5;
      const cy=y+54-Math.abs(112-x)*.59;
      disc(ctx,x,cy,9.3,colours[j]!);
      disc(ctx,x-2,cy-3,3.8,BONE);
    }
  }
  if(royal) {
    lozenge(ctx,112,153,41,58,GOLD);
    lozenge(ctx,112,153,29,45,LAPIS);
    lozenge(ctx,112,149,20,34,JADE);
  } else sun(ctx,112,148,61);
}
function sun(ctx:Pen,x:number,y:number,r:number):void {
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, dx=Math.cos(a)*r, dy=Math.sin(a)*r;
    stroke(ctx,GOLD,9,x+dx*.53,y+dy*.53,x+dx,y+dy);
  }
  disc(ctx,x,y,r*.58,BARK);
  disc(ctx,x,y,r*.51,GOLD);
  disc(ctx,x,y,r*.38,RUST);
  disc(ctx,x,y,r*.212,BONE);
}
function wayfinder(ctx:Pen):void {
  cloth(ctx,"#9f6237",BONE);
  for(let i=0;i<7;i++) {
    const x=27+i*27;
    stroke(ctx,"#5a3722",3,x,17,x+5,75,x-1,128,x+6,200);
    stroke(ctx,"#c5935a",4,x+4,17,x+11,75,x+5,128,x+12,200);
  }
  stroke(ctx,JADE,7,30,200,68,132,90,116,146,101,176,53,172,26);
  disc(ctx,112,112,72,BARK);
  disc(ctx,112,112,65,"#dda253");
  disc(ctx,112,112,59,LAPIS);
  for(let i=0;i<8;i++){
    ctx.save();
    ctx.translate(112,112);
    ctx.rotate(i*Math.PI/4);
    lozenge(ctx,0,-36,12,i%2?25:49,i%2?JADE:BONE);
    ctx.restore();
  }
  disc(ctx,112,112,20,BARK);
  disc(ctx,112,112,14,RUST);
}
function spiral(ctx:Pen):void {
  cloth(ctx,"#2c5354",GOLD);
  const points:number[]=[];
  for(let i=0;i<=80;i++) {
    const theta=i*.193,r=3+i;
    points.push(112+Math.cos(theta)*r,110+Math.sin(theta)*r);
  }
  stroke(ctx,"#481e15",24,...points);
  stroke(ctx,GOLD,17,...points);
  stroke(ctx,BONE,6,...points);
  disc(ctx,112,110,12,RUST);
  for(let i=0;i<7;i++)lozenge(ctx,26+i*28,198,13,9,JADE);
}
function ochre(ctx:Pen):void {
  cloth(ctx,"#d29861",BARK);
  for(let i=0;i<8;i++){
    const x=20+i*25;
    stroke(ctx,"#ae774c",6,x,22,x+9,69,x,187);
    lozenge(ctx,x,198,11,8,BARK);
  }
  for(const colour of [BONE,"#a52410"]){
    const edge=colour===BONE;
    disc(ctx,105,126,edge?57:51,colour);
    stroke(ctx,colour,edge?69:56,107,117,107,175);
    for(let i=0;i<4;i++){
      const x=59+i*29;
      stroke(ctx,colour,edge?29:19,x+4,105,x+(i-1)*11,31+Math.abs(i-1)*11);
    }
    stroke(ctx,colour,edge?33:22,133,132,183,94);
  }
}
function trades(ctx:Pen):void {
  // 3 × 3 cells of 72 source texels, with a folded leather tab when
  // unassigned and six pictograms matching the visible resource order.
  ctx.fillStyle="#543923";
  ctx.fillRect(-10,-10,244,244);
  for(let i=0;i<7;i++){
    ctx.save();
    ctx.translate(i%3*72,Math.floor(i/3)*72);
    ctx.fillStyle=BARK;
    ctx.fillRect(2,2,68,68);
    ctx.strokeStyle=BONE;
    ctx.lineWidth=2;
    ctx.strokeRect(7,7,58,58);
    switch(i) {
      case 0:
        stroke(ctx,"#c38d51",8,12,19,36,35,60,19);
        disc(ctx,36,40,7,GOLD);
        break;
      case 1:
        disc(ctx,26,38,14,"#d44f2d");
        disc(ctx,45,42,13,"#ee9829");
        stroke(ctx,"#adc05d",6,26,22,33,16,48,17);
        break;
      case 2:
        lozenge(ctx,36,31,16,21,"#5fd6ef");
        disc(ctx,36,41,17,"#5fd6ef");
        stroke(ctx,"#dbfffc",5,26,38,28,47,37,51);
        break;
      case 3:
        stroke(ctx,"#bf7b38",22,20,47,49,22);
        disc(ctx,23,47,11,BONE);
        disc(ctx,23,47,6,"#875023");
        break;
      case 4:
        lozenge(ctx,36,34,24,21,"#c8cbce");
        stroke(ctx,"#95959c",10,21,48,48,48);
        break;
      case 5:
        lozenge(ctx,36,36,24,25,GOLD);
        lozenge(ctx,36,36,11,11,BONE);
        break;
      case 6:
        disc(ctx,36,36,23,"#d97538");
        disc(ctx,36,36,13,BARK);
        disc(ctx,36,36,7,JADE);
        break;
    }
    ctx.restore();
  }
}
function produce(ctx:Pen):void {
  ctx.fillStyle="#29170c";
  ctx.fillRect(-6,-6,242,242);
  for(let i=1;i<=6;i++){
    ctx.save();
    ctx.translate(i%3*72,Math.floor(i/3)*72);
    if(i===2) {
      disc(ctx,36,36,35,"#21789a");
      stroke(ctx,"#9edced",5,15,37,22,47,37,51);
      stroke(ctx,"#4db4ca",5,32,14,47,20,53,27);
    } else for(let j=0;j<7;j++) {
      const t=j*Math.PI/3;
      const x=j===6?36:36+22*Math.cos(t);
      const y=j===6?36:36+22*Math.sin(t);
      if(i===1) {
        disc(ctx,x,y,13,"#722018");
        disc(ctx,x,y-2,11,j%2?"#ed4a1f":"#ffba34");
        disc(ctx,x-4,y-8,3,BONE);
        lozenge(ctx,x+6,y-9,7,5,"#7da13a");
      } else if(i===3) {
        disc(ctx,x,y,13,"#61371f");
        disc(ctx,x,y,10,"#f1ae63");
        disc(ctx,x,y,5,"#a36028");
      } else {
        const base=i===4?"#504944":i===5?"#a15e21":"#8c3520";
        const top=i===4?"#c3c0be":i===5?"#ffdb4f":j%3?"#ff924f":"#5da797";
        lozenge(ctx,x,y,16,15,base);
        lozenge(ctx,x,y-4,14,10,top);
        stroke(ctx,BONE,2,x-7,y-7,x,y-12);
      }
    }
    ctx.restore();
  }
}

function apron(ctx:Pen):void {
  cloth(ctx,"#d7ad77","#75472d");
  for(let i=0;i<2;i++) {
    const x=18+100*i;
    ctx.fillStyle=i?"#855736":"#9d5736";
    ctx.fillRect(x,57,88,123);
    stroke(ctx,BONE,4,x+3,64,x+45,96,x+84,64);
    disc(ctx,x+45,109,8,GOLD);
    for(let j=0;j<8;j++)stroke(ctx,BONE,3,x+8+j*10,167,x+10+j*10,171);
  }
}

export function drawHeirlooms(ctx:Pen,role:string):void {
  ctx.save();
  ctx.lineCap="round";
  ctx.lineJoin="round";
  ctx.translate(786,262);
  switch(role) {
    case "hero_a1":
      scorpion(ctx);
      ctx.translate(0,256);
      beads(ctx,true);
      ctx.translate(0,-510);
      cloth(ctx,LAPIS,GOLD);
      for(let i=0;i<5;i++) {
        const y=43+i*32;
        stroke(ctx,i%2?JADE:BONE,12,23,y,58,y-12,112,y+5,162,y-12,201,y);
        stroke(ctx,GOLD,4,23,y+9,58,y-3,112,y+14,162,y-3,201,y+9);
      }
      break;
    case "hearth_shaman":
      beads(ctx,false);
      ctx.translate(0,256);
      cloth(ctx,"#71321d",GOLD);
      sun(ctx,112,112,88);
      break;
    case "trail_scout": wayfinder(ctx); break;
    case "rock_slinger": spiral(ctx); break;
    case "clubman": ochre(ctx); break;
    case "civilian": case "civilian_f":
      trades(ctx);
      ctx.translate(0,256);
      apron(ctx);
      ctx.translate(0,-510);
      produce(ctx);
      break;
  }
  ctx.restore();
}
