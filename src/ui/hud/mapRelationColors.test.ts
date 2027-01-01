import {expect,it} from 'vitest';
import {mapMarkerColors,mapRelationDescription,mapRelationLegend} from './mapRelationColors';
it('keeps own/enemy marker inks and gives only actual public allied and neutral relations separate palette entries',()=>{
 const world={playerId:0,playerRelations:['Ally','Ally','Neutral','Enemy'] as const};
 expect(mapMarkerColors(world,0)).toMatchObject({building:'#498fff',buildingEdge:'#f5e2a8',unit:'#92ddff',unitEdge:'#13285a'});
 expect(mapMarkerColors(world,3)).toMatchObject({building:'#fc5244',buildingEdge:'#522117',unit:'#ff5036',unitEdge:'#491205'});
 expect(mapMarkerColors(world,1).building).toBe('#4adbb1');expect(mapMarkerColors(world,2).building).toBe('#e7bd72');
 expect(mapRelationLegend(world).map(x=>x.label)).toEqual(['Yours','Ally','Neutral','Enemy']);
 expect(mapRelationDescription(world)).toBe('blue yours, teal allies, amber neutral players, red enemies');
 const ordinary={playerId:0,playerRelations:['Ally','Enemy'] as const};
 expect(mapRelationLegend(ordinary).map(x=>x.label)).toEqual(['Yours','Enemy']);
 expect(mapRelationLegend({playerId:0,playerRelations:['Ally','Ally','Enemy','Enemy']}).map(x=>x.label)).toEqual(['Yours','Ally','Neutral','Enemy']);
 expect(mapMarkerColors({playerId:0},1)).toEqual(mapMarkerColors(ordinary,1));
});
