import {describe,expect,it} from "vitest";
import {NavGrid,TILE_BLOCKED,TILE_GATE,TILE_OPEN} from "../../src/sim/pathing/navgrid";
import {Terrain,type TileMap} from "../../src/sim/world/tileMap";

function oldSync(grid:NavGrid,map:TileMap):void{
  let changed=false;
  for(let y=0;y<grid.height;y++)for(let x=0;x<grid.width;x++){
    const i=grid.index(x,y),tile=map.tiles[i]??Terrain.Water,h=map.elevation[i]??0;
    if((grid.elevation[i]??0)!==h){grid.elevation[i]=h;changed=true;}
    let next=TILE_OPEN;
    if(tile===Terrain.Water)next=TILE_BLOCKED;
    else if((grid.gateOwner[i]??-1)>=0)next=TILE_GATE;
    else if((map.occupied[i]??0)!==0||(grid.manualBlocked[i]??0)!==0)next=TILE_BLOCKED;
    if((grid.walk[i]??TILE_OPEN)!==next){grid.walk[i]=next;changed=true;}
  }
  if(changed)grid.costVersion++;
}
describe("exact NavGrid byte-lane sync",()=>{
  it("matches the scalar rules across all terrain/occupancy bytes, unusual elevations, gates and manual edits",()=>{
    const size=256,n=size*size;
    const map:TileMap={width:size,height:size,tiles:Uint8Array.from({length:n},(_,i)=>i&255),
      occupied:Uint8Array.from({length:n},(_,i)=>i>>>8),elevation:Uint8Array.from({length:n},(_,i)=>(i*31)&255)};
    const actual=new NavGrid(size,size),expected=new NavGrid(size,size);
    for(const g of [actual,expected]){
      g.addGate(9,1,7,9,"3x1");g.addGate(10,2,31,8,"1x3");g.setGateAlliances(8,(a,b)=>a%2===b%2);
      g.blockRect(3,8,7,4);g.manualBlocked[999]=128;g.gateOwner[1001]=-12;
    }
    for(let step=0;step<12;step++){
      if(step===3)for(const g of [actual,expected])g.setGateOpen(9,true);
      if(step===4)for(const g of [actual,expected])g.setGateAlliances(8,(a,b)=>a===b);
      if(step===6)map.elevation.fill(0);
      if(step>6) {
        const i=(step*971)%n;
        map.elevation[i]=2;map.tiles[i]=Terrain.Water;map.occupied[i]=255;
        for(const g of [actual,expected]){g.walk[i+2]=2;g.elevation[i+3]=-1;g.manualBlocked[i+4]=3;}
      }
      actual.syncFromTileMap(map);oldSync(expected,map);
      expect(actual.walk).toEqual(expected.walk);expect(actual.elevation).toEqual(expected.elevation);
      expect(actual.costVersion).toBe(expected.costVersion);expect(actual.gateAccessVersion).toBe(expected.gateAccessVersion);
      for(const player of [-1,0,1,2,3,7])expect(actual.isWalkable(7,9,player)).toBe(expected.isWalkable(7,9,player));
    }
  });
  it("preserves scalar tail, nonaligned and short views, and dimension rejection",()=>{
    for(const mode of ["normal","unaligned","short"]){
      const size=13,n=size*size;
      const bytes=(length:number,offset=0)=>new Uint8Array(new ArrayBuffer(length+offset),offset,length);
      const length=mode==="short"?n-4:n,offset=mode==="unaligned"?1:0;
      const tiles=bytes(length,offset),elevation=bytes(length,offset),occupied=bytes(length,offset);
      for(let i=0;i<length;i++){tiles[i]=i%5;elevation[i]=i%4;occupied[i]=i%5===0?2:0;}
      const map={width:size,height:size,tiles,elevation,occupied};
      const actual=new NavGrid(size,size),expected=new NavGrid(size,size);
      for(let k=0;k<4;k++){
        if(k===2&&length>164){tiles[164]=1;elevation[164]=3;}
        actual.syncFromTileMap(map);oldSync(expected,map);
        expect(actual.walk).toEqual(expected.walk);expect(actual.elevation).toEqual(expected.elevation);expect(actual.costVersion).toBe(expected.costVersion);
      }
      expect(()=>actual.syncFromTileMap({...map,width:14})).toThrow("dimensions");
    }
  });
});
