/** Bounded presentation-only ornaments. No simulation entities/resources. */
export const MAX_SCENARIO_DECORATIONS=512;
export type DecorationKind='rock'|'fern'|'grass';
export interface ScenarioDecoration {kind:DecorationKind;tileX:number;tileY:number;}
export function readScenarioDecorations(value:unknown,width:number,height:number):ScenarioDecoration[]|undefined{
 if(value===undefined)return undefined;
 if(!Array.isArray(value)||value.length>MAX_SCENARIO_DECORATIONS)throw new Error('Scenario decoration limit exceeded.');
 const result:ScenarioDecoration[]=[],seen=new Set<number>();for(const d of value){
  if(!d||(d.kind!=='rock'&&d.kind!=='fern'&&d.kind!=='grass')||!Number.isInteger(d.tileX)||!Number.isInteger(d.tileY)||d.tileX<0||d.tileY<0||d.tileX>=width||d.tileY>=height)throw new Error('Invalid scenario decoration.');
  const key=d.tileY*width+d.tileX;if(seen.has(key))throw new Error('Duplicate decoration tile.');seen.add(key);result.push({kind:d.kind,tileX:d.tileX,tileY:d.tileY});
 }
 return result.sort((a,b)=>a.tileY-b.tileY||a.tileX-b.tileX);
}
