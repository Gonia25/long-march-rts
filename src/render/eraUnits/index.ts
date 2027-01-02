import { atlasPlatformTrim } from "./originalAtlasPlatformTrim";
import { Surface } from "./surfaces";
import type { MeshKit } from "../meshes";
import { aircraft } from "./air";
import { skimmer, tracked, truck } from "./chassis";
import { siege } from "./engines";
import { figure } from "./figure";
import { fleet } from "./fleet";
import { Form } from "./form";
import { cavalry, hound } from "./riders";
import { transportTravel } from "./transportTravel";
import { strategic } from "./strategic";
import { walker } from "./walkers";
import { lookFor, type Look } from "./wardrobe";

export { hasEraUnit } from "./wardrobe";

function compose(l:Look,close:boolean,inspection=false):Form {
  const f=new Form(close,inspection);
  f.surface=l.period<9 ? Surface.Timber : l.period<13 ? Surface.Alloy : Surface.Ceramic;
  switch(l.model) {
    case "jet": case "prop": case "rotor": case "balloon": case "drone":
      aircraft(f,l); break;
    case "sail": case "raft": case "steamer": case "sub": case "warship": case "carrier":
      fleet(f,l); break;
    case "cart": case "carriage": case "engine":
      siege(f,l); break;
    case "truck": truck(f,l); break;
    case "armor": tracked(f,l); break;
    case "hover": skimmer(f,l); break;
    case "walker": walker(f,l); break;
    case "horse": cavalry(f,l); break;
    case "scout":
      figure(f,l,l.model);
      hound(f,l);
      break;
    default: figure(f,l,l.model);
  }
  atlasPlatformTrim(f,l.id);
  transportTravel(f,l.id);
  return f;
}

/** The renderer holds the kit for the active archetype. No eager geometry
 * construction, hidden instanced accessories or per-unit texture downloads. */
export function buildEraUnitKit(id:string):MeshKit {
  const look=lookFor(id);
  return {
    close:compose(look,true).geometry(),
    combat:compose(look,false).geometry(),
    strategic:strategic(look).geometry(),
  };
}

/** The close-up cut is lazy, reserved for visible commanders at portrait
 * distance. It uses the same packed poses, colours, shadow and material. */
export function buildHeroPortrait(id:string) {
  const look=lookFor(id);
  if(!id.startsWith("hero_a"))throw Error("No commander portrait for "+id);
  return compose(look,true,true).geometry();
}
