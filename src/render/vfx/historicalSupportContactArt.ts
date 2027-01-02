/** Five historical care/conversion receiver-only compositions, admitted only
 * after exact observer-safe native completed treatment or allegiance event.
 * No range, healing mechanism, new buff, targeting or source gesture. */
import type {MotifElement,VisualMotifRecipe} from "../signatures/signatureRecipe";
type Raw=readonly [MotifElement["kind"],number,number,number,number,number,MotifElement["palette"],number,number,number];
const elem=(r:Raw):MotifElement=>({kind:r[0],offset:[r[1],r[2]],scale:[r[3],r[4]],rotation:r[5],palette:r[6],opacity:r[7],start:r[8],span:r[9],width:.075});
const make=(id:string,label:string,description:string,index:number,raw:readonly Raw[]):VisualMotifRecipe=>({
  name:label,description,shapeId:`historical_support_${id}_${index}`,anchor:"receiver",elements:raw.map(elem),fadeFraction:index===1?.79:.94,
});
export const HISTORICAL_SUPPORT_ART=Object.freeze({
  hearth_shaman:[
    make("hearth_shaman","Hearth Ash Blessing","Three compact muted amber petals at the actual aided receiver.",1,[
      ["facet",-.14,.13,.15,.23,-.52,"warmMetal",.82,.12,2.4],["facet",.03,.22,.16,.22,.12,"cloth",.77,.12,2.4],["facet",.18,.09,.13,.20,.63,"earth",.70,.12,2.4],
    ]),
    make("hearth_shaman","Kindled Thread","Descending warm curve and two fine inert beads close immediately.",2,[
      ["arc",-.035,.095,.23,.38,.17,"warmMetal",.73,.27,2.4],["facet",-.06,.02,.065,.08,.2,"cloth",.74,.12,2.4],["facet",.08,-.035,.058,.07,-.2,"warmMetal",.68,.12,2.4],
    ]),
  ],
  temple_oracle:[
    make("temple_oracle","Oracle Clay Seal","Shallow pale clay oval and asymmetrical embossed-looking center.",1,[
      ["arc",-.04,.08,.30,.22,.12,"earth",.78,.25,3.8],["arc",.06,.07,.29,.18,-.21,"cloth",.73,3.1,2.4],["facet",0,.14,.12,.17,.1,"stone",.62,.12,2.2],
    ]),
    make("temple_oracle","Veiled Petal Fold","Two unequal translucent petals curl inward and extinguish.",2,[
      ["arc",-.15,.19,.24,.31,-.74,"cloth",.70,.55,2.6],["arc",.13,.14,.22,.36,.83,"warmMetal",.60,.84,2.2],
    ]),
  ],
  field_chaplain:[
    make("field_chaplain","Linen Lantern","Restrained two folded linen panes and a single dim center at confirmed conversion.",1,[
      ["facet",-.12,.13,.21,.23,-.39,"cloth",.79,.1,2.2],["facet",.13,.12,.20,.21,.48,"stone",.66,.1,2.2],["bar",.0,.07,.047,.29,.05,"warmMetal",.58,.1,2.2],
    ]),
    make("field_chaplain","Quiet Circlet","Three sparse pale dots close into the exact converted receiver.",2,[
      ["facet",-.21,.18,.06,.065,.12,"cloth",.71,.12,2.2],["facet",.015,.29,.055,.061,-.12,"warmMetal",.64,.12,2.2],["facet",.20,.12,.049,.058,.18,"cloth",.61,.12,2.2],
    ]),
  ],
  field_medic:[
    make("field_medic","Linen Contact Rosette","Asymmetric folded linen rosette on the actual treated surface.",1,[
      ["facet",-.09,.09,.24,.16,-.71,"cloth",.84,.12,2.2],["facet",.13,.17,.21,.18,.54,"cloth",.78,.12,2.2],["bar",0,.245,.18,.046,.09,"warmMetal",.60,.12,2.2],
    ]),
    make("field_medic","Care-Thread Knot","Two overlapping warm-white short loops close around the same point.",2,[
      ["arc",-.07,.05,.22,.25,-.60,"cloth",.78,.22,2.5],["arc",.09,.07,.20,.20,.52,"warmMetal",.65,2.6,2.1],
    ]),
  ],
  trauma_team:[
    make("trauma_team","Triage Receipt","Neutral-white paired corner brackets at the genuinely treated point.",1,[
      ["bar",-.19,.06,.05,.24,.08,"cloth",.85,.1,2.2],["bar",.20,.07,.052,.23,-.12,"cloth",.80,.1,2.2],["bar",0,.19,.34,.047,.02,"steel",.67,.1,2.2],
    ]),
    make("trauma_team","Clearing Petal","Soft translucent asymmetric petal folds inward and dissolves.",2,[
      ["arc",-.06,.20,.23,.30,-.45,"cloth",.72,.35,2.7],["facet",.12,.15,.12,.18,.55,"cyan",.54,.12,2.2],
    ]),
  ],
} as const);
export type HistoricalSupportId=keyof typeof HISTORICAL_SUPPORT_ART;
export function isHistoricalSupport(id:string|undefined):id is HistoricalSupportId{return !!id&&Object.hasOwn(HISTORICAL_SUPPORT_ART,id);}
