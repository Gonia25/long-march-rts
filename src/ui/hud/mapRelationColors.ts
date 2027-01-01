import type { InputWorldView } from '../../input/types';

// Own/enemy ink is exactly the longstanding minimap palette. Allies and
// neutrals use distinct public relation colors, never seat/color guesses.
const colors={
  own:{building:'#498fff',buildingEdge:'#f5e2a8',unit:'#92ddff',unitEdge:'#13285a',legend:'#76c3ff',label:'Yours',description:'blue yours'},
  ally:{building:'#4adbb1',buildingEdge:'#135c49',unit:'#8fffe0',unitEdge:'#135c49',legend:'#4adbb1',label:'Ally',description:'teal allies'},
  neutral:{building:'#e7bd72',buildingEdge:'#644621',unit:'#ffe2aa',unitEdge:'#644621',legend:'#e7bd72',label:'Neutral',description:'amber neutral players'},
  enemy:{building:'#fc5244',buildingEdge:'#522117',unit:'#ff5036',unitEdge:'#491205',legend:'#ff5740',label:'Enemy',description:'red enemies'},
} as const;

type RelationView=Pick<InputWorldView,'playerId'|'playerRelations'>;
export function mapMarkerColors(world:RelationView,owner:number){
  if(owner===world.playerId)return colors.own;
  const relation=world.playerRelations?.[owner];
  return relation==='Ally'?colors.ally:relation==='Neutral'?colors.neutral:colors.enemy;
}

export function mapRelationLegend(world:RelationView){
  const other=world.playerRelations?.filter((_,owner)=>owner!==world.playerId)??[];
  // Reserve the complete legend in multi-seat matches so a live stance
  // change cannot shift neighboring field-map command hit targets. Ordinary
  // two-seat hostile games retain their existing two player-color rows.
  return other.length>1||other.some(relation=>relation!=='Enemy')
    ? [colors.own,colors.ally,colors.neutral,colors.enemy]
    : [colors.own,colors.enemy];
}
export function mapRelationDescription(world:RelationView){
  return mapRelationLegend(world).map(mark=>mark.description).join(', ');
}
