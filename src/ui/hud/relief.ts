import type { Exploration } from "../../input/exploration";

interface Relief {
  revision:number;
  canvas:HTMLCanvasElement;
  size:number;
}
const layers=new WeakMap<Exploration,Relief>();

/** Symbol work on the larger chart stays in a separate canvas, sampled
 * from the same player-known tiles as the small navigator. */
export function drawRelief(ctx:CanvasRenderingContext2D,survey:Exploration,size:number):void{
  const {width:w,height:h,fog,terrain}=survey;
  let cache=layers.get(survey);
  if(!cache){
    cache={canvas:ctx.canvas.ownerDocument.createElement("canvas"),revision:-1,size:0};
    layers.set(survey,cache);
  }
  if(cache.revision!==survey.revision||cache.size!==size) {
    const sheet=cache.canvas;
    const density=Math.min(1.5,ctx.canvas.width/size);
    if(cache.size!==size)sheet.width=sheet.height=Math.round(density*size);
    const g=sheet.getContext("2d");
    if(!g)return;
    const s=size/w;
    g.setTransform(density,0,0,density,0,0);
    g.clearRect(0,0,size,size);
    g.lineWidth=.8;
    g.strokeStyle="#dcc89029";
    g.beginPath();
    for(let i=1;i<8;i++){
      const c=size*i/8;
      g.moveTo(0,c);g.lineTo(size,c);g.moveTo(c,0);g.lineTo(c,size);
    }
    g.stroke();
    g.font="600 11px Georgia, serif";
    g.fillStyle="#f1d39c80";g.textAlign="center";
    for(let i=0;i<8;i++){
      const c=size*(i+.5)/8;
      g.fillText(String.fromCharCode(65+i),c,14);
      g.fillText(String(i+1),9,c+3);
    }
    const step=Math.max(1,Math.floor(w/118));
    for(let ty=0;ty<h;ty+=step){
      for(let tx=0;tx<w;tx+=step){
        const index=ty*w+tx;
        const light=fog?.[index]??2;
        if(!light)continue;
        const n=Math.imul(index+5,0x243f6a89)>>>0;
        const x=(tx+.28+(n%13)/30)*s,y=(ty+.28+((n>>>16)%13)/30)*s;
        const t=terrain[index];
        const k=s*step;
        g.globalAlpha=light===2?.86:.5;
        if(t===3){
          g.fillStyle="#153723";
          g.beginPath();g.moveTo(x,y-k*.84);g.lineTo(x+k*.53,y+k*.31);g.lineTo(x-k*.53,y+k*.31);g.fill();
          g.fillStyle="#73934b";
          g.beginPath();g.moveTo(x,y-k*.75);g.lineTo(x,y);g.lineTo(x-k*.52,y+k*.28);g.fill();
        }else if(t===1||t===2){
          g.fillStyle="#b9e8e357";
          if(n%4===0)g.fillRect(x-k*.6,y,k*1.4,.85);
          const edge=ty>0 && (!fog||fog[index-w]) && terrain[index-w]!==t;
          if(edge){g.fillStyle="#f8efbb9c";g.fillRect(tx*s,ty*s,k+.1,1.1);}
        }else {
          g.fillStyle=n%2?"#35250942":"#ffe9a447";
          g.fillRect(x,y,k*.4,k*.18);
        }
      }
    }
    g.globalAlpha=1;
    g.strokeStyle="#ecce8447";
    g.lineWidth=1;g.strokeRect(4,4,size-8,size-8);
    cache.size=size;
    cache.revision=survey.revision;
  }
  ctx.drawImage(cache.canvas,0,0,size,size);
}
