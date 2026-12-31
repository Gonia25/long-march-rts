import { describe, expect, it, vi } from "vitest";
import units from "../../../data/units.json";
import { SCALE } from "../../sim/math/fixed";
import { IsometricRenderer } from "../IsometricRenderer";
import { lodConfigFromCamera } from "../renderConfig";
import { Age1Environment } from "../terrain/Age1Environment";
import type { RenderSnapshot } from "../types";
import { airAnchor } from "./air";
import { buildEraUnitKit } from "./index";
import { MARCH_LIFT } from "./motion";

describe("flight presentation on the existing selection surface",()=>{
  it("keeps the cockpit anchor inside all three LODs, above the normal fighting ranks",()=>{
    for(const {id} of units.filter(u=>u.armor_class==="air_unit")) {
      const y=airAnchor(id)-MARCH_LIFT;
      expect(y,id).toBeGreaterThan(2.4);
      for(const geometry of Object.values(buildEraUnitKit(id))) {
        const {min,max}=geometry.boundingBox!;
        expect(min.y,id).toBeLessThan(y);
        expect(max.y,id).toBeGreaterThan(y);
        geometry.dispose();
      }
    }
  });

  it("projects the airborne body for drag selection and retains the ground ring on Low",()=>{
    const load=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const camera={pitchDeg:45,zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78};
    const id="sensor_drone";
    const renderer=new IsometricRenderer({
      canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"low",
      mapWidthTiles:96,mapHeightTiles:96,
      catalog:{camera,lod:lodConfigFromCamera(camera),units:[{id,age:13,pop:1,role:"Recon"}],
        unitIdByTypeIndex:[id],buildings:[],buildingIdByTypeIndex:[],resources:[],architectureSets:["Hearth-Timber"]},
    });
    const cameraView=renderer.cameraController;
    const place=(tick:number,x:number,z:number)=>{
      const frame:RenderSnapshot={tick,entities:[{
        slot:7,owner:0,typeIndex:0,posX:Math.round(x*SCALE),posY:Math.round(z*SCALE),
        hp:80,hpMax:80,flags:0,facing:0,
      }],buildings:[],resources:[],playerCivIndex:[0]};
      renderer.applySnapshot(frame,true);
      renderer.render(16);
    };
    try {
      cameraView.jumpToWorld(48,48);
      cameraView.setZoomTiles(18);
      place(1,48,48);
      const {x,y}=cameraView.worldToScreen(48,airAnchor(id),48);
      expect(renderer.getUnitsInScreenRect({x0:x-4,y0:y-4,x1:x+4,y1:y+4})).toEqual([7]);
      expect(renderer.getUnitsInLasso([{x,y:y-5},{x:x+5,y},{x,y:y+5},{x:x-5,y}])).toEqual([7]);
      const edge=cameraView.pickWorld({x:0,y:.994})!;
      place(2,edge.x,edge.z);
      expect(cameraView.worldToScreen(edge.x,airAnchor(id),edge.z).y).toBeLessThan(0);
      expect(renderer.getPerfStats().instanceCount).toBe(1);
      cameraView.jumpToWorld(14,14);
      renderer.render(16);
      expect(renderer.getPerfStats().instanceCount).toBe(0);
    } finally {
      renderer.dispose();
      load.mockRestore();
    }
  });
});
