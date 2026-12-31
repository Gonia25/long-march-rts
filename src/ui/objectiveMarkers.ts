import type { InputWorldView, PickAdapter } from "../input/types";
import type { HearthObjective } from "../sim/world/hearthObjectives";

function colors(owner:number|undefined,player:number) {
  if(owner===undefined)return {edge:"#ffdd8f",fill:"#774a17"};
  return owner===player ? {edge:"#95d8ff",fill:"#164e9d"} : {edge:"#ffa184",fill:"#972c1e"};
}

/** Match the notched standards on the field, minimap and large map. */
function standard(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,index:number,
  owner:number|undefined,player:number) {
  const {edge,fill}=colors(owner,player);
  ctx.beginPath();
  ctx.moveTo(x-r,y-r);
  ctx.lineTo(x+r,y-r);
  ctx.lineTo(x+r,y+r*1.35);
  ctx.lineTo(x,y+r*.82);
  ctx.lineTo(x-r,y+r*1.35);
  ctx.closePath();
  ctx.strokeStyle="#201006";
  ctx.lineWidth=3.5;
  ctx.stroke();
  ctx.fillStyle=fill;
  ctx.fill();
  ctx.lineWidth=1.5;
  ctx.strokeStyle=edge;
  ctx.stroke();
  if(r>=8){
    ctx.fillStyle="#fff6da";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.font="bold 12px system-ui";
    ctx.fillText(String(index+1),x,y);
  }
}

export function drawMapObjectives(ctx:CanvasRenderingContext2D,objective:HearthObjective,player:number,
  sx:number,sy:number,chart:boolean):void {
  ctx.save();
  ctx.lineJoin="round";
  objective.targets.forEach((point,index)=>{
    standard(ctx,(point.x+.5)*sx,(point.y+.5)*sy,chart?8:4,index,point.owner,player);
  });
  ctx.restore();
}

// Keep the full-screen canvas asleep when the camera is away from all zones.
export function nearObjective(world:InputWorldView,objective:HearthObjective):boolean {
  if(!world.viewport?.length)return true;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const p of world.viewport) {
    left=Math.min(left,p.x);right=Math.max(right,p.x);
    top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
  }
  const margin=objective.radius+2;
  return objective.targets.some(p=>p.x>=left-margin && p.x<=right+margin &&
    p.y>=top-margin && p.y<=bottom+margin);
}

/** The simulation tests the integer tile below each unit. Trace the exact
 * union of those tiles, using just three projections per frame at any yaw. */
export function drawControlZones(ctx:CanvasRenderingContext2D,objective:HearthObjective,player:number,pick:Pick<PickAdapter,"project">):void {
  const origin=pick.project(0,0),u=pick.project(1,0),v=pick.project(0,1);
  const ux=u.x-origin.x,uy=u.y-origin.y,vx=v.x-origin.x,vy=v.y-origin.y;
  const radius=objective.radius;
  ctx.save();
  objective.targets.forEach((point,index)=>{
    const {edge}=colors(point.owner,player);
    const x=origin.x+ux*(point.x+.5)+vx*(point.y+.5);
    const y=origin.y+uy*(point.x+.5)+vy*(point.y+.5);
    let highest=y;
    const line=(i:number,j:number)=>{
      const py=y+i*uy+j*vy;
      ctx.lineTo(x+i*ux+j*vx,py);
      highest=Math.min(highest,py);
    };
    ctx.beginPath();
    for(let i=-radius;i<=radius;i++){
      const j=Math.floor(Math.sqrt(radius*radius-i*i))+.5;
      line(i-.5,-j);
      line(i+.5,-j);
    }
    for(let i=radius;i>=-radius;i--){
      const j=Math.floor(Math.sqrt(radius*radius-i*i))+.5;
      line(i+.5,j);
      line(i-.5,j);
    }
    ctx.closePath();
    ctx.fillStyle=edge+"12";
    ctx.fill();
    ctx.strokeStyle="#201006a6";
    ctx.lineWidth=4;
    ctx.stroke();
    ctx.strokeStyle=edge;
    ctx.lineWidth=1.8;
    ctx.stroke();
    standard(ctx,x,highest-10,10,index,point.owner,player);
  });
  ctx.restore();
}
