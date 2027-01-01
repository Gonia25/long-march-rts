import type { InputEntityView } from '../../input/types';

export interface UnitHealth {
  count:number;
  hp:number;
  max:number;
  wounded:number;
  critical:number;
}
const empty=():UnitHealth=>({count:0,hp:0,max:0,wounded:0,critical:0});
function include(row:UnitHealth,u:InputEntityView){
  row.count++;
  const max=Math.max(0,u.hpMax),hp=Math.max(0,Math.min(max,u.hp));
  row.hp+=hp;row.max+=max;
  if(hp<max){row.wounded++;if(hp*3<=max)row.critical++;}
}
export function groupHealth(units:readonly InputEntityView[],owner:number){
  const all=empty(),byType=new Map<string,UnitHealth>();
  for(const u of units){
    if(!u.alive||u.owner!==owner)continue;
    include(all,u);
    let row=byType.get(u.typeId);
    if(!row){row=empty();byType.set(u.typeId,row);}
    include(row,u);
  }
  return {all,byType};
}
export const healthPct=(row:UnitHealth):number=>row.max?Math.floor(row.hp*100/row.max):0;
export function healthDetails(row:UnitHealth):string {
 return healthPct(row)+"% HP"+(row.wounded?" · "+row.wounded+" wounded":"")+(row.critical?" · "+row.critical+" critical":"");
}
