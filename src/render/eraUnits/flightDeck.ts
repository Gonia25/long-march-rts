import { Form, OPEN, SIDES, dye, type Section } from "./form";
import { Surface } from "./surfaces";
import { chevron, enamel, type Strip } from "./filigree";
import { petalPose } from "./ornamentMotion";
import { compass, seam } from "./vesselForm";
import type { Look } from "./wardrobe";

/** Faceted enamel leaves, with one shared root. Only the leading group
 * follows the existing launch tray. The surrounding petals open in place. */
export function flower(f:Form,x:number,y:number,z:number,r:number,light:number):void {
  const count=f.close?6:5;
  const root=f.vertex(x,y+.078,z,0xffdfb6,1,f.pose,.5,.5,Surface.Grain,3);
  for(let i=0;i<count;i++){
    const t=i*Math.PI*2/count, long=i%2;
    const c=Math.cos(t)*r,s=Math.sin(t)*r;
    const v=long?1:.77;
    const a=f.vertex(x+.497*c+.223*s,y+.053,z+.497*s-.223*c,
      long?light:0x81879c,.85,f.pose,.09,.394,Surface.Ceramic);
    f.vertex(x+v*c+.101*s,y+(long?.127:.099),z+v*s-.101*c,
      long?0xfae3de:light,1,f.pose,.513,.917,Surface.Ceramic);
    f.vertex(x+.52*c-.164*s,y+.029,z+.52*s+.164*c,
      long?light:0xd4e5d3,1.15,f.pose,.931,.404,Surface.Ceramic);
    f.patch([root,a+1,a,root,a+2,a+1]);
  }
}

type Deck=[z:number,left:number,right:number];
/** Three plans sharing a rolled edge. Timber and straight coamings give
 * way to a flared asymmetric deck, then to the two swept petals of the
 * drone tender. The shoulder throws a real shadow on the hull below. */
function platform(f:Form,l:Look,z:number,y:number):void {
  const navy=l.id==="supercarrier", drone=l.id==="drone_carrier";
  const stations:Deck[]=navy?[
    [-z,-.383,.522],[-1.374,-.627,.643],[.57,-.817,.637],[1.347,-.537,.532],[z,-.354,.409],
  ]:drone?[
    [-z,-.231,.231],[-1.122,-.547,.547],[.041,-.63,.621],[1.141,-.533,.533],[z,-.112,.112],
  ]:[
    [-z,-.406,.406],[-1.51,-.603,.603],[.849,-.615,.615],[1.539,-.534,.534],[z,-.42,.42],
  ];
  if(!f.close)stations.splice(3,1);
  const tile=navy||drone?Surface.Skin:Surface.Timber;
  const deck=navy?0x3b4956:drone?0x30243e:0x785943;
  const trim=drone?0xcd99db:navy?0x9bbfe2:0xffeed6;
  const first=f.mark;
  // Share the rolled rim vertices with the deck itself. The inboard
  // edge belongs to the dark field. Only the lip catches the pulse.
  for(let j=0;j<stations.length;j++){
    const [d,left,right]=stations[j]!,u=.046+.908*j/(stations.length-1);
    const start=f.mark, band=navy?.113:.093;
    const lip=(x:number,v:number)=>{
      const mark=f.vertex(x,y,d,dye(trim,3),1.279,f.pose,u,v,tile);
      if(navy||drone)f.ornament(mark,"radiance");
    };
    // The tactical deck extends its own sides to the waterline.
    // Keep the full overhang and stepped hull for low camera angles.
    const bottom=(x:number,shade:number,v:number)=>{
      const extent=Math.min(Math.abs(x)*.843,j===0?.267:j===stations.length-1?.083:.406);
      const rake=j===0?.081:j===stations.length-1?-.134:0;
      if(f.close)f.vertex(x*.843,y-.154,d,0x262537,shade,f.pose,u,v,tile);
      else f.vertex(Math.sign(x)*extent,-.012,d+rake,dye(0x262537,1),shade,f.pose,u,v,tile);
    };
    bottom(right,.583,.035);
    lip(right,.061);
    f.vertex(right-band,y,d,deck,1.093,f.pose,u,.117,tile);
    f.vertex(left+band,y,d,deck,.937,f.pose,u,.883,tile);
    lip(left,.939);
    bottom(left,.611,.965);
    if(j)seam(f,start-6,start,6);
  }
  f.patch([first,first+4,first+1,first,first+5,first+4]);
  const last=f.mark-6;
  f.patch([last,last+1,last+4,last,last+4,last+5]);
  if(navy){
    enamel(f,"y",[[-.321,y+.009,-1.66],[.367,y+.009,-1.66],
      [-.024,y+.009,.966],[-.641,y+.009,.966]],0x646f7e,Surface.Skin);
    if(f.close){
      f.surface=Surface.Wings;
      f.panel([[-.333,y-.143,-z-.009],[.433,y-.143,-z-.009],[.462,y-.007,-z-.009],
        [-.362,y-.007,-z-.009]],0xe6cb95,true);
    }
  }
  if(drone)for(const s of SIDES){
    const petals:Section[]=[
      [s*.872,y+.265,-1.772,0,0,0xe6b55e],
      [s*.606,y+.084,-.569,.187,.217,dye(0x503370,2)],
      [s*.278,y+.082,1.773,0,0,0xf0bf54],
    ];
    if(f.close)petals.splice(2,0,[s*.665,y+.051,.444,.155,.142,0x9684af]);
    f.loft("z",petals,f.close?5:3,OPEN,Surface.Ceramic);
  }
}

/** These are folds in the carrier's static mesh. They have no gameplay
 * entity, selection proxy or tick. One travels with the original tray. */
function parked(f:Form,y:number,z:number,modern:boolean,lead:boolean):void {
  const x=modern?-.151:-.094, span=modern?.301:.342;
  const edge=(s:number):Strip[number]=>[
    [x+s*span*.933,y+.016,z-(modern?.212:.041)],
    [x+s*span,y+.023,z+(modern?-.097:.063)],modern?0x526987:0x27292c,0xf7e1ad,
  ];
  f.surface=Surface.Grain;
  f.ribbon([edge(-1),[[x,y,z-.112],[x,y,z+.157],0x738594,0xe4e1d0],edge(1)],false);
  if(f.close)f.fabric([[x,y+.032,z-.081],[x,y+.147,z-.237],
    [x,y+.001,z-.247]],modern?0x7593ac:0xa13516);
  if(f.close||lead)f.loft("z",[[x,y+.022,z-.266,0,0,0x845529],[x,y+.039,z+.086,.065,.076,0x28374b],
    [x,y+.024,z+.302,0,0,0xf3e9cf]],3,OPEN,Surface.Ceramic);
}

export function carrier(f:Form,l:Look,z:number,top:number):void {
  const drone=l.id==="drone_carrier", modern=l.id==="supercarrier";
  const deck=top+.109;
  platform(f,l,z,deck);
  if(modern)compass(f,[-.166,deck+.024,-.031],.431,0,true);
  if(!drone&&!modern){
    chevron(f,[0,deck+.023,1.636],.427,.419,.131,0xfff4de);
    enamel(f,"y",[[-.031,deck+.009,-1.735],[.031,deck+.009,-1.735],
      [.031,deck+.009,1.214],[-.031,deck+.009,1.214]],0xf3e4c5,Surface.Rib);
  }
  const old=f.pose;
  for(let i=-1;i<2;i++) {
    const zz=i*(drone?.916:.812);
    const h=deck+.034;
    if(drone){
      f.pose=i===1?[0,-.031,.212]:petalPose(-.047,zz);
      if(f.close||i===1)flower(f,-.047,h,zz,i===0?.491:.413,i===0?0xdb8df4:0x8340c4);
      else enamel(f,"y",[[-.428,h,zz],[-.047,h+.057,zz-.392],[.334,h,zz],[-.047,h+.057,zz+.392]],
        0x67377d,Surface.Rosette);
      f.pose=old;
      if(i===0) {
        const halo=f.mark;
        // Orbital Carousel Seal replaces the prior generic deck ring with
        // four distinct blue-white facets on the same visible deck orbit.
        for(let j=0;j<4;j++){
          const angle=j*Math.PI/2,dx=Math.cos(angle),dz=Math.sin(angle),x=-.047+.33*dx,z1=.024+.33*dz;
          enamel(f,"y",[[x+.12*dx,h+.025,z1+.12*dz],[x-.07*dz,h+.025,z1+.07*dx],[x-.086*dx,h+.025,z1-.086*dz],[x+.07*dz,h+.025,z1-.07*dx]],j%2?0xb7e6ff:0xf3edfa);
        }
        f.ornament(halo,"orbit",-.047,.024);
      }
    }else if(!modern||i!==0){
      if(i===1)f.pose=[0,-.031,.212];
      parked(f,h,zz,modern,i===1);
    }
  }
  f.pose=old;
}
