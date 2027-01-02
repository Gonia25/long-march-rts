import { Form, SIDES, type Point } from "./form";
import { FOAM } from "./ornamentMotion";
import { Surface } from "./surfaces";

/** Distinct native-travel details. These are attached mesh surfaces using
 * the existing packed oar, wheel, wake and bank channels. No transfer or
 * occupancy indication: those events have no proven presentation source. */
export const TRANSPORT_TRAVEL_IDS = ["log_ferry","troop_galley","steam_transport","hover_carrier"] as const;

export function transportTravel(f:Form,id:string,strategic=false):void {
  const prior=f.pose, surface=f.surface;
  if(id==="log_ferry"){
    // Split reed-colour steering blades. Follow the actual oarlock stroke.
    f.surface=Surface.Timber;
    for(const s of SIDES){
      const start=f.mark;
      const hubY=strategic?.274:.394, hubZ=strategic?.021:-.376;
      const blade: Point[] = strategic
        ? [[s*.72,.083,-.35],[s*.86,.063,-.52],[s*.91,.06,-.29]]
        : [[s*.77,.103,-.78],[s*.95,.064,-.967],[s*.87,.068,-.711]];
      if(strategic)f.panel(s>0?blade:blade.slice().reverse(),0xe8a95c);else f.fabric(blade,0xe8a95c);
      f.rigMotion(start,hubY,hubZ,91);
    }
  } else if(id==="troop_galley"){
    // Twin bow-to-aft foam crescents widen only through ordinary hull drive.
    f.surface=Surface.Grain;
    for(const s of SIDES){
      f.pose=[.34,s*.69,FOAM/256];
      const a=f.vertex(s*.29,.095,.64,0x83aeb1), b=f.vertex(s*.39,.092,.29,0xc3e7d8);
      const c=f.vertex(s*.43,.08,-.78,0x538889);
      f.patch(s>0?[a,b,c]:[a,c,b]);
    }
  } else if(id==="steam_transport"){
    // A bronze diagonal quadrant on the turning paddle wheel, not a cargo flag.
    f.surface=Surface.Alloy;
    for(const s of SIDES){
      const start=f.mark,x=s*.49;
      f.fabric([[x,.361,-.219],[x,.59,-.34],[x,.64,-.219]],0xf4bf66);
      f.wheel(start,.361,-.219);
    }
  } else if(id==="hover_carrier"){
    // Paired flexible side-panel tips follow the already-rendered bank.
    f.surface=Surface.Ceramic;
    const start=f.mark;
    for(const s of SIDES){
      const a=f.vertex(s*.56,.58,-.52,0xa2f9fb), b=f.vertex(s*.61,.541,-.87,0x3e9b9e);
      const c=f.vertex(s*.79,.511,-.63,0xe6ca8e);
      f.patch(s>0?[a,b,c]:[a,c,b]);
    }
    f.ornament(start,"flex");
  }
  f.pose=prior;f.surface=surface;
}
