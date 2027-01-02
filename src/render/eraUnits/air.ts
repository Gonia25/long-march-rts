import { MARCH_LIFT } from "./motion";
import { jet, airscrew, rotor } from "./wings";
import { glazing, seam, shell } from "./vesselForm";
import { Surface } from "./surfaces";
import { petalPose } from "./ornamentMotion";
import { enamel, inlay, pennant, type Strip } from "./filigree";
import { BOTH, FLIGHT, Form, OPEN, REST, SIDES, dye, type Point, type Section } from "./form";
import { hasEraUnit, lookFor, type Look } from "./wardrobe";

const ENGINE=0x3e4047;

export const BALLOON_LIFT=1.414;
function balloon(f:Form,l:Look):void {
  const start=f.mark, sail=0xf0d7a6, red=0x9d4529;
  f.loft("y",[[0,.437,0,.139,.133,0x6c4727],
    [0,.648,0,.178,.177,0xb48250],[0,.698,0,.18,.179,0x5f3920]],4,BOTH,Surface.Check,Surface.Timber);
  f.ornament(start,"flex");
  const bags=f.mark;
  if(f.close)for(const s of SIDES)f.loft("y",[[s*.181,.439,0,.057,.072,0xe1ad6b],
    [s*.194,.651,0,.022,.037,0x926346]],5,2,Surface.Canvas);
  f.ornament(bags,"wave");

  // A scalloped envelope. Stagger the two seams at the equator so
  // the vermilion band is cut into the surface of the silk itself.
  const n=f.close?12:6;
  const rows=[
    null,
    [.597,1.431,dye(l.cloth,3)],
    [.632,1.508,dye(0x912c1f,1)],
    [.671,1.669,red],
    [.681,1.718,sail],
    [.691,1.95,sail],
    [.446,2.289,0xffebbe],
  ] as const;
  const mouth=f.vertex(0,.824,0,0x82421b,1,f.pose,.5,.009,Surface.Canvas);
  const sequence=f.close?[1,2,3,4,5,6]:[1,3,5,6];
  for(const j of sequence){
    const band=f.mark;
    for(let k=0;k<n;k++){
      const t=k*2*Math.PI/n, odd=k%2, h=odd?-.084:.087;
      const [radius,height,paint]=rows[j]!;
      const r=radius+(j===1||j===2?.411*h:j===3||j===4?.104*h:0);
      const y=height+(j>=1&&j<5?h:0);
      const ink=odd&&j>=4?(j===4?0xf3ba74:j===5?0xe5a459:0xbb721d):paint;
      f.vertex(r*Math.cos(t),y,-r*Math.sin(t),ink,1,f.pose,odd?.958:.042,.048+(y-.892)*.62,Surface.Canvas);
    }
    if(j===1)for(let k=0;k<n;k++)f.triangle(mouth,band+(k+1)%n,band+k);
    else seam(f,band-n,band,n,false,true);
  }
  const center=f.vertex(0,2.438,0,0xebc77b,1,f.pose,.5,.969,Surface.Canvas);
  for(let i=0;i<n;i++)f.triangle(center-n+i,center-n+(i+1)%n,center);
  f.surface=Surface.Canvas;
  for(const s of SIDES) {
    for(const i of SIDES) {
      const cable=f.shaft([s*.438,1.613,i*.437],[s*.153,.684,i*.147],.021,0x8a6649,0,0x36251d,3,OPEN);
      f.ornament(cable,"flex");
    }
    if(f.close)pennant(f,[s*.638,1.737,-.126],.582,.167,dye(l.cloth,5),l.trim);
  }
  // A raised compass on the crown, with short brass intercardinal points.
  for(let i=0;i<8;i+=f.close?1:2){
    const t=i*Math.PI/4, r=i%2?.297:.448;
    enamel(f,"y",[[0,2.486,0],[Math.cos(t-.528)*.143,2.423,Math.sin(t-.528)*.143],
      [Math.cos(t)*r,i%2?2.368:2.309,Math.sin(t)*r],
      [Math.cos(t+.528)*.143,2.423,Math.sin(t+.528)*.143]],i%2?0x8b341d:dye(0x273a47,4));
  }
  f.fit(start,1,0,BALLOON_LIFT);
}

/** Clear the canopy and keep the same flight level across all three
 * tiers. The short-range medic stays beside the troops it repairs. */
export function flightLevel(l:Look):number {
  if(l.model==="balloon") return 1.754+BALLOON_LIFT;
  if(l.model==="prop") return 2.948;
  if(l.model==="jet") return l.id==="stealth_bomber" || l.id==="orbital_bomber" ? 3.087 : 3.263;
  if(l.model==="rotor") return 2.652;
  if(l.model==="drone") return l.id==="recon_satellite" ? 3.176 : l.id==="nano_medic" ? .893 : 2.449;
  return 0;
}

/** The small ground medic hovers by its squad. Only true air units have
 * a displaced selection centre and a second target at their ground ring. */
export function airAnchor(id:string):number {
  if(!hasEraUnit(id) || id==="nano_medic") return 0;
  const y=flightLevel(lookFor(id));
  return y>0 ? y+MARCH_LIFT : 0;
}

/** Continuous graphite keel, a pair of ivory return blades and a
 * scalloped dorsal fairing. Amber and lapis follow the folded seams.
 * Keep the suspended brackets outside the banking nacelles. */
function orbital(f:Form,y:number):void {
  const ivory=0xc5b6a2, champagne=0x857261, gold=0xd29a5e, bronze=0x875339;
  const basalt=0x252330,blue=0x1339ef,ice=0x96e4ff,glass=0x0c1533;
  const hull:Section[]=[
    [0,y+.102,-1.057,.121,.127,0x282439],
    [0,y+.034,-.648,.323,.268,dye(0x44414f,2)],
    [0,y-.041,.214,.331,.266,dye(0x3d3947,2)],
    [0,y-.111,.848,.153,.127,basalt],
    [0,y-.139,1.084,0,0,bronze],
  ];
  if(!f.close)hull.splice(3,1);
  shell(f,hull,Surface.Skin,f.close?6:4);
  // The high tumblehome gives way to an inset cockpit. The first
  // station lies behind the bezel and the last sinks into the prow.
  glazing(f,f.close?[
    [.135,y+.055,.277,.267,0x182444],[.361,y+.078,.203,.213,0x5274b3],
    [.669,y+.006,.143,.161,0x273d6c],[.947,y-.086,.044,.071,0x476699],
    [1.004,y-.144,.027,.023,0x11192e],
  ]:[
    [.12,y+.11,.196,.18,0x233768],[.59,y+.05,.151,.146,0x507da4],[.967,y-.128,.029,.043,0x20253d],
  ],glass);
  const dorsal:Section[]=[
    [0,y+.163,-1.043,0,0,basalt],
    [0,y+.283,-.681,.285,.132,dye(0x695c57,2)],
    [0,y+.249,-.353,.349,.179,0x837469],
    [0,y+.174,.159,.324,.206,0x4e4442],
  ];
  if(!f.close)dorsal.splice(2,1);
  shell(f,dorsal,Surface.Alloy,f.close?6:4,1);
  f.surface=Surface.Grain;
  {
    // The three narrow flutes have the same camber as the roof.
    const crest=f.mark;
    for(const i of [-1,0,1]){
      const x=i*.092,w=f.close?i===0?.025:.018:.029;
      const stripe:Strip=[
        [[x-w,y+.431,-.647],[x+w,y+.431,-.647],blue,ice],
        [[x-w,y+.439,-.346],[x+w,y+.439,-.346],blue,ice],
        [[x-.006,y+.412,.018],[x+.006,y+.412,.018],blue,blue],
      ];
      if(!f.close)stripe.splice(1,1);
      f.ribbon(stripe.reverse(),false);
    }
    f.ornament(crest,"radiance");
    // A backward-swept return around the tail. Give its crown a
    // narrow warm lip and a deep blue reflective inner wall.
    const cowl=f.mark;
    const curl:Strip=[], rim:Strip=[], returnEdge:Strip=[];
    const n=f.close?6:4;
    for(let i=0;i<=n;i++){
      const t=(-.096+1.192*i/n)*Math.PI, x=Math.cos(t), a=Math.sin(t);
      const throat:Point=[.248*x,y+.109+.295*a,-.651-.353*a];
      const edge:Point=[.355*x,y+.16+.349*a,-.68-.441*a];
      const lip:Point=[.397*x,y+.134+.285*a,-.71-.515*a];
      curl.push([throat,edge,blue,i===n/2?ice:0x446cff]);
      rim.push([edge,lip,0x684631,ivory]);
      returnEdge.push([lip,throat,champagne,0x342837]);
    }
    f.ribbon(curl,false);
    f.ornament(cowl,"radiance");
    if(f.close){
      f.ribbon(rim,false);
      f.ribbon(returnEdge,false);
    }
  }
  for(const s of SIDES) {
    // An S-shaped cheek separates the glass from the shadowed intake.
    // The upper and side faces meet along the same polished arris.
    const blade=f.mark;
    const chine=(z:number,x:number,h:number,w:number,ink:number)=>{
      const t=.12+.79*(z+1)*.47;
      const drop=.033+.37*w;
      f.vertex(s*(x-w),y+h+.012,z,dye(ink,1),.82,f.pose,.12,t,Surface.Alloy);
      f.vertex(s*x,y+h,z,ivory,.94,f.pose,.68,t,Surface.Alloy);
      f.vertex(s*(x+.014),y+h-drop,z,bronze,1,f.pose,.733,t,Surface.Alloy);
      if(f.close)f.vertex(s*(x-.351*w),y+h-.031-1.86*drop,z,dye(basalt,2),.55,f.pose,.947,t,Surface.Alloy);
      const n=f.close?4:3;
      if(f.mark>blade+n)seam(f,f.mark-2*n,f.mark-n,n,s>0);
    };
    if(f.close)chine(-.926,.247,.174,.093,champagne);
    chine(-.316,.414,.307,.166,0x9f8978);
    chine(.211,.378,.088,.137,0x735e4a);
    if(f.close)chine(.544,.299,.146,.127,champagne);
    chine(.919,.122,-.067,.065,0x826b51);
    if(f.close)chine(1.062,.029,-.101,.029,gold);
    const x=s*.801;
    const link:Section[]=[
      [s*.247,y+.053,-.119,.078,.215,dye(0x383540,1)],
      [x,y+.093,-.151,.053,.156,0x6e6966],
    ];
    if(s<0)link.reverse();
    f.loft("x",link,f.close?4:3,OPEN,Surface.Skin);
    if(f.close){
      const side=f.mark;
      enamel(f,"z",[[s*.31,y+.057,.104],[s*.747,y+.08,.033],
        [s*.75,y+.12,.036],[s*.31,y+.104,.121]],blue);
      f.ornament(side,"radiance");
    }
    const pod:Section[]=[
      [x,y+.049,-.535,.189,.175,dye(basalt,3)],
      [x,y+.066,.176,.194,.203,0x56493f],
      [x,y+.027,.329,.153,.142,f.close?0x312937:0x645251],
    ];
    // The broad end planes of the outriggers carry through the low
    // tier. Join the two ends directly at that scale.
    if(!f.close)pod.splice(1,1);
    shell(f,pod,Surface.Skin,f.close?8:4);
    if(f.close){
      enamel(f,"x",[[x+s*.198,y+.084,-.312],[x+s*.199,y+.028,-.287],
        [x+s*.199,y-.032,.162],[x+s*.201,y+.012,.146]],gold);
      // The sky line on each shoulder breaks at an exposed dark spline.
      enamel(f,"y",[[x-.056,y+.242,-.357],[x+.056,y+.242,-.357],
        [x+.035,y+.279,.166],[x-.035,y+.279,.166]],basalt,Surface.Skin);
      const glow=f.mark;
      f.panel([[x-.108,y+.042,-.54],[x+.108,y+.042,-.54],
        [x+.05,y+.112,-.54],[x-.05,y+.112,-.54]],0x4881ff,true);
      for(const i of SIDES) {
        const dx=x+i*.039;
        enamel(f,"z",[[dx-.016,y-.046,.333],[dx+.016,y-.046,.333],
          [dx+.017,y+.104,.333],[dx-.017,y+.104,.333]],i===s?blue:0x77a9ff);
      }
      const night:Strip=[
        [[x+s*.133,y-.128,-.366],[x+s*.192,y-.092,-.366],blue,basalt],
        [[x+s*.156,y-.216,-.127],[x+s*.203,y-.142,-.124],blue,ice],
        [[x+s*.122,y-.136,.176],[x+s*.188,y-.081,.168],blue,basalt],
      ];
      f.ribbon(s>0?night:night.reverse(),false);
      f.ornament(glow,"radiance");
    }
    const rim=f.mark;
    const bracket:Strip=[
      [[s*1.14,y+.087,.273],[s*1.166,y+.078,.264],gold,ivory],
      [[s*1.304,y+.089,.138],[s*1.391,y+.046,.139],ivory,blue],
      [[s*1.344,y+.085,-.087],[s*1.425,y+.032,-.082],blue,ice],
      [[s*1.301,y+.095,-.286],[s*1.38,y+.049,-.301],ivory,blue],
      [[s*1.114,y+.066,-.517],[s*1.127,y+.056,-.513],gold,ivory],
    ];
    if(!f.close)bracket.splice(2,1);
    f.ribbon(s<0?bracket.reverse():bracket,false);
    if(f.close)f.loft("y",[[s*1.224,y+.005,-.099,0,0,blue],
      [s*1.224,y+.097,-.099,.056,.061,0xc9f7ff],[s*1.224,y+.18,-.099,0,0,blue]],3);
    f.ornament(rim,"flex");
  }
  // Seat the optical edge on the front face of a deep arch.
  const pivot:Point=[0,y+.107,.208];
  const rim=f.mark;
  inlay(f,"z",pivot,.339,.342,.137,blue,ice,f.close?9:5,-.045,.545);
  f.ornament(rim,"radiance");
  if(f.close){
    const cap:Strip=[];
    for(let j=0;j<=9;j++){
      const t=(-.045+.59*j/9)*2*Math.PI;
      const dx=Math.cos(t),dy=Math.sin(t);
      cap.push([[dx*.327,y+.107+dy*.34,.213],[dx*.373,y+.107+dy*.375,.079],
        j===0||j===9?gold:ivory,bronze]);
    }
    f.ribbon(cap,false);
    const sill=f.mark;
    for(const s of SIDES){
      const edge:Strip=[
        [[s*.169,y+.25,.254],[s*.144,y+.254,.254],blue,ice],
        [[s*.116,y+.127,.67],[s*.099,y+.132,.67],blue,blue],
        [[s*.045,y-.082,.927],[s*.039,y-.089,.927],ice,blue],
      ];
      f.ribbon(s<0?edge.reverse():edge,false);
    }
    // Gilded Canopy Latch: paired metallic cheek inlays fitted to the
    // same canopy sill, making the pale finish read as its own machine.
    for(const side of SIDES)enamel(f,"z",[[side*.06,y+.185,.273],[side*.173,y+.185,.266],[side*.14,y+.233,.262],[side*.06,y+.219,.273]],side>0?0xffdda2:0xb8e6ff);
    f.ornament(sill,"radiance");
  }
}

function gunship(f:Form,l:Look):void {
  const y=flightLevel(l);
  if(l.id==="orbital_gunship")return orbital(f,y);
  const tilt=l.id==="stealth_gunship", paint=tilt?0x26313f:0x5d5d41;
  const bone=tilt?0x668790:0xe5b970;
  const hull:Section[]=[
    [0,y+.151,tilt?-.904:-1.321,.048,.051,dye(paint,4)],
    [0,y+.012,-.341,.263,.213,dye(paint,3)],
    [0,y-.047,.238,.272,.189,paint],
    [0,y-.147,.879,0,0,bone],
  ];
  if(f.close) {
    hull.splice(3,0,[0,y-.115,.668,.142,.128,tilt?0x283647:0x3f493d]);
    if(!tilt)hull.splice(1,0,[0,y+.098,-.964,.078,.083,0xe1c480],
      [0,y+.081,-.827,.093,.102,dye(0x3a443b,5)]);
  }
  shell(f,hull,Surface.Skin,f.close?6:4,2);

  // Seat the canopy into a lowered foredeck. Let the reflection flow
  // over the stepped crown, down to a black sill on each cheek.
  glazing(f,[
    [tilt?-.279:-.061,y+.052,.156,.098,0x304754],
    [.278,y+.043,.212,.203,tilt?0x82b2bb:0x7894ae],
    [.751,y-.142,.064,.049,0x17364a],
  ],tilt?0x192735:0x1e2b36);
  if(!tilt) {
    f.shaft([0,y+.126,-.123],[0,y+.504,-.123],.069,ENGINE,.041,bone,3,1);
    rotor(f,[0,y+.487,-.123],1.179);
    const tail=f.mark;
    f.fabric([[0,y+.081,-.821],[0,y+.491,-1.252],[0,y+.459,-1.383],
      [0,y+.038,-1.36]],dye(paint,4));
    if(f.close){
      f.fabric([[-.357,y+.115,-1.177],[0,y+.133,-1.002],[.357,y+.115,-1.177],
        [0,y+.118,-1.219]],0xc5b67e);
      for(const s of SIDES)enamel(f,"x",[[s*.006,y+.306,-1.059],[s*.006,y+.38,-1.135],
        [s*.006,y+.342,-1.383],[s*.006,y+.269,-1.372]],bone);
    }
    f.ornament(tail,"flex");
  }else{
    const crescent=f.mark;
    inlay(f,"y",[0,y+.233,-.314],.276,.363,.217,0x2386ab,0xb2ffe9,f.close?7:4,.013,.487);
    f.ornament(crescent,"radiance");
    if(f.close)enamel(f,"y",[[.024,y+.236,-.324],[.193,y+.176,-.032],
      [.131,y+.217,-.359],[.071,y+.236,-.437]],0xd99347);
  }
  for(const s of SIDES){
    const x=s*(tilt?.801:.483);
    const support:Section[]=[
      [s*.127,y+.016,-.108,.084,.253,dye(paint,2)],
      [x,y+(tilt?.129:-.078),-.112,.051,.148,dye(bone,1)],
    ];
    f.loft("x",s>0?support:support.reverse(),3,OPEN,Surface.Skin);
    if(tilt){
      const wing:Section[]=[
        [x*.87,y+.077,-.538,.067,.084,0x497181],
        [x,y+.099,-.099,.184,.136,dye(paint,4)],
        [x*.951,y+.039,.437,0,0,bone],
      ];
      if(f.close)wing.splice(2,0,[x,y+.067,.214,.136,.131,0x405669]);
      shell(f,wing,Surface.Skin,f.close?6:4,2);
      f.shaft([x,y+.206,.002],[x,y+.428,.002],.038,ENGINE,.026,bone,3,OPEN);
      rotor(f,[x,y+.417,.002],.594);
      const light=f.mark;
      inlay(f,"y",[x,y+.216,.062],.126,.256,.291,l.glass,0xfff7b6,f.close?5:3,.521,.979);
      f.ornament(light,"radiance");
    }else{
      // A blue shard inset through the flank of the cockpit.
      enamel(f,"x",[[s*.236,y+.019,.298],[s*.113,y-.083,.668],
        [s*.172,y+.089,.422],[s*.231,y+.123,.254]],0x69addb);
      if(f.close){
        f.loft("z",[[x,y-.078,-.338,.074,.078,0x282e2f],
          [x,y-.068,.246,.101,.096,dye(paint,1)],
          [x,y-.061,.383,0,0,0x262828]],5,2,Surface.Skin);
        f.shaft([s*.141,y-.177,-.31],[s*.141,y-.227,.521],.028,ENGINE,.02,ENGINE,3,OPEN);
      }
    }
  }
}

function satellite(f:Form,l:Look,y:number):void {
  // An astrolabe with hinged, bowed lapis panels. Their tips
  // flank a silver observer. A moving chart ring ticks past its axis.
  const ivory=0xf3ebcf, blue=0x293d58, indigo=0x493b84, gold=0xdeae62;
  const body:Section[]=[
    [0,y,-.372,.068,.083,gold],
    [0,y,-.039,.223,.216,dye(blue,3)],
    [0,y,.318,.132,.139,0x182336],
  ];
  if(f.close)body.splice(2,0,[0,y,.207,.153,.164,0xd8bb86]);
  shell(f,body,Surface.Skin,f.close?6:4);
  if(f.close)inlay(f,"z",[0,y,.324],.101,.103,.39,0x6d82c0,ivory,7);
  if(f.close){
    // Meridian Bookmark: a tall silver-blue reflection in the observer case.
    const mark=f.mark;
    enamel(f,"z",[[-.032,y-.095,.335],[.028,y-.095,.335],[.028,y+.094,.335],[-.032,y+.094,.335]],0xb4e3ff);
    f.ornament(mark,"radiance");
    const bookmark=f.mark;
    enamel(f,"z",[[-.012,y+.053,.339],[.009,y+.053,.339],[0,y+.132,.336]],ivory);
    f.ornament(bookmark,"meridianBookmark");
  }
  else {
    // The combat-detail case retains its existing top enamel, plus a single
    // narrow fitted bookmark triangle at its forward face.
    const panel=f.mark;
    enamel(f,"y",[[-.122,y+.217,-.116],[.12,y+.217,-.116],
      [.107,y+.173,.168],[-.109,y+.173,.168]],ivory,Surface.Star);
    f.ornament(panel,"radiance");
    const bookmark=f.mark;
    enamel(f,"z",[[-.025,y-.061,.323],[.025,y-.061,.323],[0,y+.105,.324]],0xc9f0ff);
    f.ornament(bookmark,"meridianBookmark");
  }

  for(const s of SIDES){
    const blade=f.mark;
    const leaf:Strip=[
      [[s*.121,y,-.121],[s*.121,y,.097],dye(l.trim,2),dye(l.trim,2)],
      [[s*.358,y+.073,-.211],[s*.379,y+.062,.171],dye(blue,4),dye(blue,4)],
      [[s*.741,y+.073,-.193],[s*.706,y+.13,.188],indigo,blue],
      [[s*.951,y-.035,-.188],[s*.953,y+.011,.071],dye(gold,3),gold],
    ];
    if(!f.close)leaf.splice(2,1);
    f.surface=Surface.Port;
    f.ribbon(s>0?leaf:leaf.reverse());
    f.ornament(blade,"flex");
  }
  const halo=f.mark;
  // One faceted bevel is shared by the front and back. The raised
  // cartouches live in the same rotating plane as the ring.
  const n=f.close?12:8;
  for(let j=0;j<3;j++){
    const start=f.mark;
    for(let k=0;k<n;k++){
      const a=k*2*Math.PI/n;
      const r=j===1?.612:.574;
      const ink=j===1?ivory:k%3?indigo:gold;
      f.vertex(r*Math.cos(a),y+r*Math.sin(a),-.306+j*.029,ink,1,f.pose,.5,.5,Surface.Grain,3);
    }
    if(j)seam(f,start-n,start,n,false,true);
  }
  for(const s of SIDES){
    const x=s*.581;
    enamel(f,"z",[[x-.124,y,-.241],[x,y-.061,-.241],[x+.124,y,-.241],[x,y+.061,-.241]],gold);
    if(f.close)enamel(f,"z",[[-.044,y+x,-.247],[0,y+x-.138,-.247],
      [.044,y+x,-.247],[0,y+x+.138,-.247]],ivory);
  }
  f.ornament(halo,"halo",0,y);
}

function drone(f:Form,l:Look):void {
  const y=flightLevel(l);
  if(l.id==="recon_satellite")return satellite(f,l,y);
  const medic=l.id==="nano_medic";
  const plate=medic?0xf0e8d4:0x414a56, lamp=medic?0x66ffb9:0x70ddff;
  const glass=medic?0x1b423e:0x1b2e45;
  const body:Section[]=[
    [0,y,medic?-.399:-.499,0,0,medic?0x2fbd98:0x697484],
    [0,y,-.012,.258,.216,dye(plate,2)],
    [0,y-.031,.354,medic?.163:.132,.129,glass],
  ];
  if(f.close){
    body.splice(2,0,[0,y+.006,.218,.212,.157,medic?0xc5ead7:0x374054]);
  }
  // A pod for each folded wing. The medic wears round porcelain pads,
  // the scout has a sharper jet-black eye and a fin-like outer cheek.
  if(medic)f.loft("z",body,f.close?8:6,1,Surface.Grain,Surface.Grain);
  else shell(f,body,Surface.Skin,f.close?6:4);
  for(const s of SIDES){
    const x=s*(medic?.401:.459);
    f.shaft([s*.141,y,.057],[x,y,-.074],.071,ENGINE,.048,plate,3,OPEN);
    const fin=f.mark;
    const lens:Section[]=[
      [x,y-.116,0,0,0,medic?lamp:0x223445],
      [x,y+.062,-.048,.207,medic?.274:.233,dye(plate,4)],
      [x*.982,y+.103,-.081,.126,.147,medic?0x44bfa3:0x253853],
    ];
    f.loft("y",lens,f.close?7:4,BOTH,medic?Surface.Grain:Surface.Skin,medic?Surface.Ceramic:Surface.Rib);
    if(!medic&&f.close){
      enamel(f,"y",[[x+s*.035,y+.078,.139],[x+s*.186,y+.072,.036],
        [x+s*.164,y+.076,-.151],[x+s*.115,y+.124,-.018]],0x77d1fd);
      enamel(f,"y",[[x-s*.109,y+.117,-.14],[x+s*.071,y+.119,-.127],[x,y+.074,-.264]],0xffda76);
    }
    f.ornament(fin,"flex");
    if(medic){
      const arm=f.mark;
      if(f.close)f.bend([[[s*.126,y-.062,0],.048,plate],[[s*.309,y-.216,.133],.046,plate],
        [[s*.204,y-.389,.227],.027,lamp]],3,1);
      else f.loft("y",[[s*.204,y-.389,.227,0,0,lamp],[s*.309,y-.216,.133,.059,.063,plate],
        [s*.126,y-.062,0,.058,.061,plate]],3,OPEN,Surface.Grain);
      f.articulate(arm,"floatCast",y-.062,0);
      const eyes=f.mark, xx=s*.061;
      enamel(f,"z",[[xx-.028,y-.073,.363],[xx+.026,y-.073,.363],
        [xx+.034,y+.029,.363],[xx-.034,y+.029,.363]],lamp);
      f.ornament(eyes,"radiance");
    }
  }
  if(medic){
    const prior=f.pose;
    f.pose=petalPose(0,-.019);
    // Six alternating porcelain and mint petals unfold with existing support arms.
    const count=12;
    const root=f.vertex(0,y+.243,-.019,0x1c7863,1,f.pose,.5,.5,Surface.Grain);
    for(let j=0;j<count;j++){
      const t=j*2*Math.PI/count;
      const r=j%2?.155:.053;
      f.vertex(r*Math.cos(t),y+.216,-.019-r*Math.sin(t),j%4===1?0xf8f2d9:0x30cf87,1,f.pose,.5,.5,Surface.Grain);
    }
    for(let j=0;j<count;j++)f.triangle(root,root+1+j,root+1+(j+1)%count);
    f.pose=prior;
  }else{
    f.surface=Surface.Skin;
    f.fabric([[0,y+.074,-.109],[0,y+.346,-.467],[0,y+.029,-.466]],dye(l.cloth,4));
    const iris=f.mark;
    inlay(f,"z",[0,y-.032,.377],.199,.198,.203,0x254488,lamp,f.close?10:5,0,.938);
    f.ornament(iris,"halo",0,y-.032);
    if(f.close){
      // Silver-blue crescent follows the actual observed body bank, not
      // the continuous decorative rim and not a sensing/observation event.
      const eyelid=f.mark;
      enamel(f,"z",[[-.094,y+.012,.396],[0,y+.065,.396],[.094,y+.012,.396],[0,y+.026,.403]],0xceeaf4);
      f.ornament(eyelid,"silverEyelid");
      const lower=f.mark;
      enamel(f,"z",[[-.061,y-.050,.396],[.062,y-.050,.396],[0,y-.078,.403]],0x8dbde6);
      f.ornament(lower,"halo",0,y-.032);
    }else{
      // A low-cost fitted crescent shard in the actual combat LOD.
      const eyelid=f.mark;
      enamel(f,"z",[[-.094,y+.012,.396],[0,y+.065,.396],[.094,y+.012,.396]],0xceeaf4);
      f.ornament(eyelid,"silverEyelid");
    }
    if(f.close){
      const dots=f.mark;
      for(let i=0;i<3;i++){
        const t=i*Math.PI*2/3, x=.111*Math.cos(t),z=.111*Math.sin(t);
        f.loft("y",[[x,y+.21,z,.038,.038,lamp],[x,y+.274,z,0,0,0xffefc3]],3,2);
      }
      f.ornament(dots,"orbit");
    }
  }
}

export function aircraft(f:Form,l:Look):void {
  f.pose=FLIGHT;
  f.surface=Surface.Alloy;
  if(l.model==="balloon") balloon(f,l);
  else if(l.model==="prop") airscrew(f,l,flightLevel(l));
  else if(l.model==="jet") jet(f,l,flightLevel(l));
  else if(l.model==="rotor") gunship(f,l);
  else drone(f,l);
  f.pose=REST;
}
