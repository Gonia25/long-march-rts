import type {LocalSignatureRecipe} from "./signatureRecipe";

/** These four accents are strictly departure presentation, not observation,
 * detection, reveal, targeting, or a claim that the scout found anything. */
export const RECON_TRAVEL_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({
  scout_hound:{
    id:"scout_hound",signal:"travel",
    visual:{name:"Ochre Trail Kick",description:"A restrained pair of earthy flecks briefly lifts beside the moving scout's feet, no phantom companion or detected target.",shapeId:"ochre_trail_kick",anchor:"source",fadeFraction:.44,elements:[
      {kind:"facet",offset:[-.23,-.14],scale:[.12,.06],rotation:-.9,start:0,span:0,width:.018,opacity:.43,palette:"earth"},
      {kind:"arc",offset:[.14,-.12],scale:[.24,.08],rotation:.3,start:.65,span:1.55,width:.026,opacity:.38,palette:"warmMetal"}
    ],particle:"grit"},
    movement:{name:"Wayfinder Forward Gather",description:"At verified stride onset, the upper body dips and turns in a small gathering motion while the regular footfall remains unchanged.",gestureId:"wayfinder_forward_gather",bodyFamily:"foot",prepare:[0,0,0,0],release:[.045,.17,.08,-.13],settle:[.024,-.07,.03,.046],settleFraction:.76,travelAttenuation:.1,alternateTwist:false}
  },
  obs_balloon:{
    id:"obs_balloon",signal:"travel",
    visual:{name:"Canvas Tension Fold",description:"Two short fabric-toned curved highlights mark the gondola's newly observed departure instead of a scanning effect.",shapeId:"canvas_tension_fold",anchor:"source",fadeFraction:.55,elements:[
      {kind:"arc",offset:[-.19,.18],scale:[.22,.31],rotation:.14,start:1.2,span:2.1,width:.027,opacity:.38,palette:"cloth"},
      {kind:"arc",offset:[.12,.05],scale:[.15,.22],rotation:-.18,start:4.15,span:1.38,width:.018,opacity:.32,palette:"warmMetal"}
    ]},
    movement:{name:"Buoyant Gondola Rock",description:"At actual departure, the balloon's whole rendered assembly rocks into travel and slowly recovers without moving its world position.",gestureId:"buoyant_gondola_rock",bodyFamily:"air",prepare:[0,0,0,0],release:[.028,.04,0,.115],settle:[.017,-.032,0,-.055],settleFraction:.93,travelAttenuation:.07,alternateTwist:false}
  },
  sensor_drone:{
    id:"sensor_drone",signal:"travel",
    visual:{name:"Cool Chassis Departure Flecks",description:"Short angular cyan and alloy facets on the drone's body fade inward at actual motion onset; no scan radius or detection marker.",shapeId:"cool_chassis_departure_flecks",anchor:"source",fadeFraction:.31,elements:[
      {kind:"bar",offset:[-.21,.04],scale:[.31,.048],rotation:-.65,start:0,span:0,width:.021,opacity:.55,palette:"cyan"},
      {kind:"facet",offset:[.13,.14],scale:[.11,.075],rotation:.52,start:0,span:0,width:.018,opacity:.38,palette:"steel"},
      {kind:"bar",offset:[.23,-.04],scale:[.17,.035],rotation:.4,start:0,span:0,width:.014,opacity:.33,palette:"cyan"}
    ]},
    movement:{name:"Drone Compact Travel Cant",description:"The visible drone gives a crisp compact pitch with a slight counter-twist before the authored travel pose continues.",gestureId:"drone_compact_travel_cant",bodyFamily:"air",prepare:[0,0,0,0],release:[.026,-.09,0,-.15],settle:[.013,.065,0,.047],settleFraction:.69,travelAttenuation:.08,alternateTwist:false}
  },
  recon_satellite:{
    id:"recon_satellite",signal:"travel",
    visual:{name:"Prismatic Panel Fold",description:"Two offset violet and blue fragments and a narrow silver facet slide away from the visible craft's body at departure; not a signal about unseen terrain.",shapeId:"prismatic_panel_fold",anchor:"source",fadeFraction:.36,elements:[
      {kind:"facet",offset:[-.26,.14],scale:[.19,.095],rotation:-.28,start:0,span:0,width:.023,opacity:.57,palette:"violet"},
      {kind:"arc",offset:[.06,-.035],scale:[.34,.10],rotation:.7,start:2.25,span:1.18,width:.026,opacity:.47,palette:"cyan"},
      {kind:"facet",offset:[.19,.12],scale:[.09,.16],rotation:.6,start:0,span:0,width:.018,opacity:.39,palette:"steel"}
    ]},
    movement:{name:"Satellite Slow Axis Unfurl",description:"The craft visually counter-rotates into its departure with a broad, composed settling pitch without altering direction or path.",gestureId:"satellite_slow_axis_unfurl",bodyFamily:"air",prepare:[0,0,0,0],release:[.02,.16,0,.07],settle:[.013,-.095,0,-.032],settleFraction:.96,travelAttenuation:.05,alternateTwist:false}
  }
});
