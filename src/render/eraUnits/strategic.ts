import { BALLOON_LIFT, flightLevel } from "./air";
import { FLOAT, BREATHE, RECOIL, REST, SWELL, Form, OPEN, TOP, dye, tint } from "./form";
import type { Look } from "./wardrobe";

/**
 * At 55+ tiles a horse still needs a head, and a jet should keep its heading.
 * Retain depth and owner colour instead of a camera-facing rectangle. Shapes
 * are grouped by outline and never add a second draw to a unit.
 */
export function strategic(l:Look):Form {
  const f=new Form(false), team=dye(l.cloth,4), shadow=tint(l.lining,.61);
  switch(l.model) {
    case "balloon":
      f.pose=FLOAT;
      f.loft("y",[[0,.601,0,0,0,shadow],[0,1.526,0,.674,.673,team],
        [0,2.085,0,.561,.559,0xdbc697],[0,2.421,0,0,0,l.trim]],4);
      f.fit(0,1,0,BALLOON_LIFT);
      break;
    case "jet": case "prop": case "rotor": case "drone": {
      f.pose=FLOAT;
      const s=l.model==="drone"?.539:1;
      const y=flightLevel(l);
      f.loft("z",[[0,y+.027,-.941*s,0,0,l.metal],[0,y,-.231*s,.277*s,.229*s,team],
        [0,y-.079,s,0,0,l.shell]],4);
      const rotor=l.model==="rotor";
      const z=l.model==="jet"?-.497:-.159;
      f.fabric([[-1.11*s,y,z*s],[1.11*s,y,z*s],[0,y,.448*s]],l.shell);
      if(rotor) f.fabric([[-1.029,y+.483,-.057],[1.029,y+.483,-.057],[0,y+.403,.09]],team);
      else f.fabric([[0,y-.035,-.789*s],[0,y+.349,-.897*s],[0,y+.032,-.277*s]],team);
      break;
    }
    case "sail": case "raft": case "steamer": case "sub": case "warship": case "carrier": {
      f.pose=SWELL;
      const carrier=l.model==="carrier", wood=l.period<9;
      const z=carrier?1.756:l.model==="raft"?.847:1.306;
      f.loft("z",[[0,.211,-z,.32,.144,shadow],[0,.211,z*.505,carrier?.5:.397,.172,team],
        [0,.213,z,0,0,l.metal]],4,2);
      if(l.model==="sail") {
        f.fabric([[-.522,.31,.011],[.522,.31,.011],[.416,1.757,.133],[-.416,1.757,.133]],0xe7d1a2);
      } else f.loft("y",[[0,.303,0,.246,.311,wood?l.trim:l.shell],[0,l.model==="sub"?.61:.961,0,0,0,team]],4);
      break;
    }
    case "armor": case "truck": case "hover": case "engine": case "cart": case "carriage": {
      const h=l.model==="hover"?.206:.039;
      f.pose=l.model==="hover"?[0,-.042,-.035]:[0,.021,-.042];
      f.loft("y",[[0,h,0,.523,.899,shadow],[0,.583,0,.454,.753,dye(l.shell,3)],
        [0,.861,-.18,0,0,l.metal]],4);
      f.pose=RECOIL;
      if(l.model==="armor" || l.model==="carriage") f.shaft([0,.636,.058],[0,.69,1.278],.123,l.metal,0,shadow,3,OPEN);
      if(l.model==="engine") f.shaft([0,.376,-.891],[0,1.689,.55],.215,l.trim,0,l.shell,3,OPEN);
      break;
    }
    case "walker": {
      const h=l.period>=17?1.314:l.id==="plasma_suppressor"?.649:
        l.id==="laser_aa_walker" || l.id==="aa_mech" || l.id==="siege_walker"?.796:1;
      f.pose=BREATHE;
      f.loft("y",[[0,.093,0,.388*h,.215*h,shadow],[0,1.342*h,0,.618*h,.394*h,dye(l.shell,2)],
        [0,1.885*h,.031,0,0,l.metal]],4);
      f.pose=RECOIL;
      f.loft("z",[[0,1.291*h,.299*h,.216,.18,l.glass],[0,1.294*h,.677*h,0,0,l.metal]],4);
      break;
    }
    case "horse":
      f.pose=BREATHE;
      f.loft("y",[[0,.049,0,.173,.47,shadow],[0,.895,0,.33,.652,0x835138],
        [0,1.838,-.063,0,0,team]],4);
      f.pose=RECOIL;
      f.shaft([0,.722,.391],[0,1.487,.826],.217,team,.134,tint(l.shell,.677),3,TOP);
      break;
    default: {
      const sage=l.model==="oracle" || l.model==="avatar";
      const pole=l.model==="spear" || sage;
      const rifle=l.model==="longarm" || l.model==="marksman" || l.model==="launcher" || l.model==="heavy";
      const cloak=sage || l.model==="leader" || l.model==="marksman";
      f.pose=BREATHE;
      f.loft("y",[
        [0,.041,cloak?-.119:0,cloak?.334:.186,cloak?.262:.116,shadow],
        [0,1.222,.019,.321,.204,team],
        [0,1.719,.076,0,0,l.period>=13?l.shell:l.trim],
      ],4);
      const weapon=f.mark;
      if(pole){f.shaft([-.324,.173,.149],[-.363,2.215,.447],.059,l.metal,.042,l.trim,3,TOP);f.articulate(weapon,sage?"cast":"thrust");}
      else if(rifle){f.shaft([-.126,1.092,.063],[-.123,1.079,1.063],.093,l.metal,0,l.shell,3,OPEN);f.articulate(weapon,"recoil");}
      else if(cloak) f.fabric([[-.237,1.326,-.091],[.279,1.218,-.091],[0,.161,-.472]],l.shell);
      else {f.shaft([-.246,.939,.107],[-.349,.872,.587],.104,l.metal,0,l.trim,3,OPEN);f.articulate(weapon,l.model==="bow"||l.model==="crossbow"?"bow":l.model==="shield"?"recoil":"slash");}
      break;
    }
  }
  f.pose=REST;return f;
}
