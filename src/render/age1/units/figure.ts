/**
 * Indexed clothing and anatomy on the bind skeleton of the seven Hearth
 * characters. Dimensions below are in the source rig's metres, facing +Z.
 * Sections describe continuous skin across elbows and knees. Leather
 * straps and the overhanging skirts have their own edges and normals.
 */
import * as THREE from "three";

type Finish = {
  color: number;
  skin?: number;
  fabric?: number;
  dye?: number;
  grain?: number;
};
type Course = [height: number, x: number, z: number, width: number, depth: number,
  joint: string, finish: Finish, light: number, nextJoint?: string, weight?: number];
type Point = { x:number; y:number; z:number; light:number; u:number; v:number };
type Tailor = (p: Point, row:number, column:number, sine:number, cosine:number) => void;

const buckskin: Finish = {color:0x8a5636,grain:2};
const boot: Finish = {color:0x70462c,grain:2};
const rawhide: Finish = {color:0xb68450,grain:2};
const leather: Finish = {color:0x452d20,grain:2};
const braid: Finish = {color:0xdeac68,grain:2};
const ivory: Finish = {color:0xe5cc9c,grain:3,fabric:.18};

class Form {
  readonly sections: [string,number,number][]=[];
  private readonly positions:number[]=[];
  private readonly colors:number[]=[];
  private readonly indices:number[]=[];
  private readonly joints:number[]=[];
  private readonly weights:number[]=[];
  private readonly surface:number[]=[];
  private readonly dye:number[]=[];
  private readonly uv:number[]=[];
  private readonly bones = new Map<string,number>();
  private readonly color = new THREE.Color();

  constructor(skeleton:THREE.Skeleton) {
    skeleton.bones.forEach((b,i)=>this.bones.set(b.name,i));
  }

  private vertex(p:Point, a:string, b:string, w:number, f:Finish) {
    const primary=this.bones.get(a), secondary=this.bones.get(b);
    if (primary===undefined || secondary===undefined) throw new Error("Missing Hearth joint "+a+"/"+b);
    this.joints.push(primary,secondary,0,0);
    this.weights.push(1-w,w,0,0);
    this.positions.push(p.x,p.y,p.z);
    const c=this.color.setHex(f.color).multiplyScalar(p.light);
    this.colors.push(c.r,c.g,c.b);
    this.surface.push(1,f.skin??0,0,f.fabric??0);
    this.dye.push(f.dye??0);
    // Six inset swatches in the space below the prop maps.
    // Mirrored U closes the seam without splitting the animation samples.
    // Leave white at the right edge for unpainted bone and head pieces.
    const swatch=f.grain??0;
    if(!swatch)this.uv.push(1005/1024,929/1024);
    else if(swatch===9) {
      // The ruler uses one source map, leaving the upper inset free.
      this.uv.push((786+224*p.u)/1024,(8+224*p.v)/1024);
    } else if(swatch===8) {
      // Only a worker's closed tab has this 72px cut. Its trade selects
      // the adjacent cell within the same tile in the existing vertex pass.
      this.uv.push((790+64*p.u)/1024,(266+64*p.v)/1024);
    } else if(swatch>=6) {
      this.uv.push((786+224*p.u)/1024,(262+(swatch-6)*256+224*p.v)/1024);
    } else this.uv.push((24+swatch*158+132*p.u)/1024,(790+144*p.v)/1024);
  }

  private join(a:number,b:number,c:number,d:number) {
    this.indices.push(a,b,c,c,b,d);
  }

  loft(name:string, sides:number, rows:Course[], fit?:Tailor) {
    this.sections.push([name,this.positions.length/3,sides]);
    for (let i=0;i<rows.length;i++) {
      const [y,x,z,w,d,joint,finish,light,other=joint,weight=0]=rows[i]!;
      const start=this.positions.length/3;
      for(let k=0;k<sides;k++){
        const angle=2*Math.PI*k/sides, s=Math.sin(angle), c=Math.cos(angle);
        const p={x:x+w*s,y,z:z+d*c,light,u:1-Math.abs(2*k/sides-1),v:1-i/(rows.length-1)};
        fit?.(p,i,k,s,c);
        this.vertex(p,joint,other==="Thigh" ? (s>0?"ThighL":"ThighR") : other,weight,finish);
        const here=start+k, next=start+(k+1)%sides;
        if(i) this.join(here-sides,next-sides,here,next);
      }
    }
  }

  // An oblique hide baldric passes over one shoulder and around the ribs.
  // Midline samples carry the lit ridge. The darker returns hug the skin.
  sling(reverse:number, sash:Finish, thick:number, build:number) {
    this.sections.push(["strap",this.positions.length/3,3]);
    const path=[
      [-.153,1.075,.096],[-.112,1.142,.118],[-.052,1.222,.14],
      [.015,1.311,.172],[.079,1.386,.184],[.13,1.458,.119],
      [.144,1.494,.039],[.135,1.49,-.062],[.091,1.434,-.121],
      [.028,1.338,-.147],[-.058,1.226,-.139],[-.114,1.14,-.111],[-.15,1.075,-.067]
    ] as const;
    const start=this.positions.length/3;
    for (let i=0;i<path.length;i++) {
      const [x,y,z]=path[i]!;
      const weight=THREE.MathUtils.smoothstep(y,1.08,1.26);
      for(let k=-1;k<=1;k++) {
        const t=k*reverse;
        const offset=t*thick;
        const turn=i===6 ? 0 : i===7 ? -.35 : Math.sign(z);
        const lift=(1-Math.abs(t))*.009;
        this.vertex({
          x:x*reverse*build+t*thick*reverse,
          y:y-turn*offset*(i<6||i>8?.72:.3)+(i===6?lift:0),
          z:z+turn*(lift-offset*x*3.18),light:k===0?1.14:k<0?.57:.78,
          u:(k+1)*.5,v:i/(path.length-1)
        },"Spine","Chest",weight,sash);
        const a=start+i*3+k+1;
        if(k<1 && i) this.join(a-3,a-2,a,a+1);
      }
    }
  }

  /** A front panel falls over the split of the two thighs, with the
   * lower corners following the step. Keep the crease under the belt. */
  panel(hem:number, side:number, trim:Finish, face:Finish) {
    const start=this.positions.length/3;
    this.sections.push(["panel",start,5]);
    for(let i=0;i<4;i++) {
      const y=[hem-.035,hem+.046,.917,1.052][i]!;
      const depth=[.235,.244,.184,.16][i]!;
      for(let k=0;k<5;k++) {
        const u=(k-2)*.5;
        const x=u*(.14-.014*i)+side*(1-i/4);
        const fold=k===1||k===3;
        const shade=k===0||k===4?.72:fold?.81:1.17;
        this.vertex({
          x,y:y+(i<2?.048*Math.abs(u)+.032*u:0), z:depth-.86*x*x+(fold?-.003:.013),
          u:k/4,v:[.977,.8,.27,.12][i]!,light:shade*(i===3?.56:1)
        },"Hips",x>0?"ThighL":"ThighR",i<=1?.46:i===2?.11:0,i===0?trim:face);
        const a=start+i*5+k;
        if(k<4 && i) this.join(a-5,a-4,a,a+1);
      }
    }
  }

  /** A continuous five-column piece. The rear pieces wind in reverse.
   * Each level draws a subset of the same creases and pinned joints. */
  applique(style:"train"|"collar"|"map"|"trade"|"hide"|"sash", field:Finish) {
    const start=this.positions.length/3, rear=style==="train" || style==="map" || style==="trade";
    this.sections.push(["inlay",start,5]);
    for(let i=0;i<4;i++)for(let k=0;k<5;k++) {
      const t=(k-2)*.5, edge=Math.abs(t);
      const side=rear?-t:t;
      const u=k/4,v=[1,.72,.28,0][i]!;
      let a="Chest", b="Chest", w=0;
      let x:number,y:number,z:number;
      switch(style) {
        case "train":
          x=side*(.227+.2*v)-.268*v;
          y=1.408-.951*v+(edge-.44)*.107*v;
          z=-.263-.454*v+.109*edge*edge;
          a="Spine";
          w=1-.73*v;
          break;
        case "collar":
          x=side*(.227+.108*Math.sin(v*Math.PI)-.092*v);
          y=1.507-.318*v+.169*edge*edge*v;
          z=.166+.145*v-.135*edge*edge+.063*Math.sin(v*Math.PI);
          break;
        case "map":
          x=.182*side-.049;
          y=1.436-.384*v+.039*t;
          z=-.274-.131*v+.056*t;
          break;
        case "trade":
          x=.128*side;
          y=1.474-.249*v+.017*t;
          z=-.411+.051*v+.04*edge*edge;
          break;
        case "hide":
          x=.195+.144*side+.058*v;
          y=1.493-.273*v-.039*side-.045*edge*edge+.018*Math.sin(k*2.7)*v;
          z=.14+.075*v-.052*edge**2+.026*Math.sin(v*Math.PI);
          b="UpperArmL";
          w=.32+.37*v+.21*side;
          break;
        case "sash":
          x=-.096+side*.122-v*.077;
          y=1.06-.509*v+.047*side*v;
          z=.154+.103*v-.051*edge*edge;
          a="Hips"; b="ThighR";
          w=.58*v;
          break;
      }
      const fold=style==="train" || style==="sash" ? (k%2?-.022:.018) : 0;
      this.vertex({x,y,z:z+(rear?-fold:fold),u,v,light:1.04-.19*edge+fold*7},a,b,w,field);
      const j=start+i*5+k;
      if(k<4 && i)this.join(j-5,j-4,j,j+1);
    }
  }

  /** The inner face of the ruler's train has its own normals. Share the
   * same edge profile as the embroidered outer side with a broad return. */
  lining() {
    const start=this.positions.length/3;
    this.sections.push(["inlay",start,3]);
    const ink:Finish={color:0x9d3120,dye:-.75,grain:1};
    const border:Finish={...ink,color:0xdf9942};
    for(let i=0;i<4;i++)for(let k=0;k<3;k++){
      const side=k-1, edge=Math.abs(side), v=[1,.72,.28,0][i]!;
      const j=start+i*3+k;
      const x=side*(.227+.2*v)-.268*v;
      const y=1.408-.951*v+(edge-.44)*.107*v;
      const z=-.263-.454*v+.109*edge*edge-.018;
      this.vertex({x,y,z,light:edge?.97:1.04,u:k*.5,v},"Spine","Chest",1-.73*v,i===0?border:ink);
      if(i && k<2)this.join(j-3,j-2,j,j+1);
    }
  }

  /** Fold a single pelt over the near shoulder and down the back.
   * The lower teeth and the inner return follow the same upper arm as
   * the ochre panel on the front. No extra motion samples per frame. */
  hide() {
    const start=this.positions.length/3;
    this.sections.push(["trim",start,7]);
    for(let j=0;j<5;j++) for(let k=0;k<7;k++) {
      const u=k/6,v=j*.25;
      const t=Math.sin(3.7*k);
      const x=.055+.303*u+.028*v+.014*t*v;
      const y=1.497+.025*Math.sin(Math.PI*u)-.077*u*u-
        [.32,.117,.001,.056,.18][j]!+.039*t*(1-v);
      const z=[-.205,-.17,-.057,.098,.169][j]!+.022*t-.055*u**3;
      const light=([.61,.81,1.09,.94,.83][j]!+.204*t);
      this.vertex({x,y,z,u,v:1-v,light},"Chest","UpperArmL",.08+u*.77,
        {color:k===0||k===6?0x603829:j===0?0xe2c293:0xb28862,grain:3});
      const i=start+j*7+k;
      if(j && k<6)this.join(i-6,i-7,i+1,i);
    }
  }

  /** Bound neck and shoulder opening. Carry the cord around the back
   * and keep a little clearance at the point of the sternum. */
  edging(width:number, tip:number, ink:Finish, upper:Finish) {
    const start=this.positions.length/3, n=14;
    this.sections.push(["trim",start,n]);
    for(let j=0;j<3;j++)for(let k=0;k<n;k++) {
      const a=k*Math.PI*2/n,x=Math.sin(a),z=Math.cos(a);
      const deep=Math.max(0,z)**4;
      const w=width-j*.023;
      const point=tip*deep;
      const p={x:x*w,y:1.464+.021*j+.019*x*x-point,
        z:z*(.143-j*.021)+deep*.329*tip+.005+.007*(j===1?1:0),
        u:1-Math.abs(k/7-1),v:1-j*.5,light:j===0?.68:j===1?1.43:.92};
      this.vertex(p,"Chest","Neck",j*.093,j===1?upper:ink);
      const i=start+j*n+k, next=k===n-1?i-n+1:i+1;
      if(j)this.join(i-n,next-n,i,next);
    }
  }

  /** Carved shells, pebbles and bone toggles are part of the garment.
   * Taper the ends into the cloth instead of drawing unseen back caps. */
  carving(x:number,y:number,z:number,r:number,h:number,ink:Finish,joint="Chest"){
    ink={...ink,dye:-.5};
    this.loft("charm",3,[
      [y-h,x-.009,z-.009,r*.19,r*.26,joint,ink,.68],
      [y,x,z,r,r,joint,ink,1.1],
      [y+h,x+.005,z-.005,r*.26,r*.3,joint,ink,.93],
    ]);
  }

  finish():THREE.BufferGeometry {
    const g=new THREE.BufferGeometry();
    g.userData.sections=this.sections;
    g.setIndex(this.indices);
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(this.colors,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(this.uv,2));
    g.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(this.joints,4));
    g.setAttribute("skinWeight",new THREE.Float32BufferAttribute(this.weights,4));
    g.setAttribute("_surface",new THREE.Float32BufferAttribute(this.surface,4));
    g.setAttribute("_dye",new THREE.Float32BufferAttribute(this.dye,1));
    g.computeVertexNormals();
    return g;
  }
}

function torso(body:Form, build:number, vest:Finish | undefined, waist:number,complexion:number) {
  const skin={color:complexion,skin:1,grain:vest?.grain??4};
  const outer=vest??{...skin,grain:4};
  const neck=build>1.09?.062:build<.93?.047:.054;
  // Broad upper back, recessed centre between the pectorals, full
  // shoulder girdle, dark hollows at the throat and under the arms.
  body.loft("torso",12,[
    [1.018,0,0,.161*waist,.12,"Hips",outer,.66,"Spine",.54],
    [1.14,0,-.002,.17*waist,.126,"Spine",outer,.93],
    [1.222,0,.001,.185*build,.131,"Spine",outer,.89,"Chest",.74],
    [1.318,0,.006,.201*build,.145,"Chest",outer,.94],
    [1.386,0,.007,.219*build,.145,"Chest",outer,1.06],
    [1.423,0,.003,.23*build,.13,"Chest",outer,1.11],
    [1.466,0,-.002,.203*build,.109,"Chest",outer,1.025],
    [1.497,0,.003,neck*1.25,neck*1.173,"Chest",outer,.71,"Neck",.25],
    [1.537,0,-.006,neck,neck*.976,"Neck",skin,.859],
    [1.627,0,-.007,neck*.948,neck*1.106,"Head",skin,.498,"Neck",.43]
  ],(p,row,_k,x,z)=>{
    if(vest && row<7){
      // Keep the hem braid on the skirt and close soft gathers at the belt.
      const roll=.5+.5*Math.cos(_k*3.14);
      if(row<4){
        p.z+=(.017*roll-.005)*z;
        p.x+=(.016*roll-.006)*x;
        p.light*=.717+.42*roll;
      }
      p.v=.051+p.v*.682;
    }
    if(row>6){ p.v=.11; p.u=.026; }
    const i=row+1;
    if (i<2 || i>8) return;
    const inside=1-Math.abs(x), mid=inside**6;
    if(z>0){
      const swell=1-mid;
      if(i===5||i===6) {
        p.z+=swell*z*.026-mid*.006;
        if(waist<.9) {
          p.z+=swell*z*(i===5?.022:.009);
          p.y-=.02*swell*z;
        }
        p.light*=1.11-.27*mid;
      } else if(i===7) {
        p.y-=.027*mid;
        p.light*=.72+.44*swell;
      }
    }else{
      p.light*=.98-.43*mid;
      if(i===4) p.light*=.81+.17*mid;
      p.z+=mid*.022;
    }
    p.light*=1-.29*Math.abs(x)**4;
    const strap=Math.abs(p.x-(p.y-1.29)*.843);
    p.light*=.72+.28*THREE.MathUtils.smoothstep(strap,.04,.119);
  });
}

function waistcloth(body:Form, hem:number, cloth:Finish, worker:boolean, royal:boolean) {
  // The skirt is pinned at the belt, then picks up the movement of
  // the corresponding thigh. Uneven pleats and the inset lining read
  // in silhouette even at a three-quarter rear view.
  const sweep=hem<.4?.347:hem<.6?.313:worker?.278:.262;
  const trim={...(royal?braid:worker?rawhide:leather),grain:1};
  body.loft("hem",14,[
    [hem+.017,0,0,sweep-.039,.177,"Hips",trim,.33,"Thigh",.57],
    [hem,0,0,sweep,.216,"Hips",trim,.91,"Thigh",.57],
    [hem+.048,0,.001,sweep-.004,.217,"Hips",cloth,1,"Thigh",.53],
    [.889,0,-.007,worker?.246:.23,.169,"Hips",cloth,1.07,"Thigh",.16],
    [1.051,0,-.002,.184,.143,"Hips",cloth,.64],
    [1.082,0,-.003,.176,.135,"Hips",trim,.56,"Spine",.26]
  ],(p,i,k,x,z)=>{
    if(i===5)return;
    const ridge=k%2===0;
    if(i<=2){
      p.y+=.019*Math.sin(k*4.2)+.043*Math.abs(x)-.063*Math.max(0,z)**3;
      if(!worker && !royal) p.y-=.03*x+.036*Math.max(0,-z);
      p.x+=x*(ridge?.013:-.01);
      p.z+=z*(ridge?.018:-.013);
    }
    if(i===3){
      p.x+=x*(ridge?.01:-.003);
      p.z+=z*(ridge?.013:-.006);
    }
    p.light*=ridge?1.28:.558;
    p.v=[.99,.97,.84,.3,.091,.02][i]!;
  });
  body.loft("belt",8,[
    [1.022,0,0,.198,.157,"Hips",boot,.69,"Spine",.18],
    [1.036,0,0,.201,.156,"Hips",royal?braid:boot,1.17,"Spine",.27],
    [1.089,0,0,.188,.148,"Spine",royal?rawhide:boot,.96,"Hips",.36],
    [1.101,0,0,.185,.144,"Spine",royal?ivory:rawhide,1.06,"Hips",.28]
  ],(p,_i,_k,x,z)=>{p.y+=x*.021-.009*z;p.v=.14+.75*p.v;});
}

function mantle(body:Form, fur:Finish, long:boolean, royal:boolean) {
  // Split feathered tips hang clear of the upper arms. The long
  // back panels follow the spine on the run and settle over the hips.
  body.loft("mantle",22,[
    [1.337,0,0,.301,.234,"Chest",fur,.88,"Spine",long?.32:.085],
    [1.388,0,0,.292,.202,"Chest",fur,.95],
    [1.493,0,-.009,.226,.155,"Chest",fur,1.25],
    [1.531,0,0,.091,.089,"Neck",fur,.8,"Chest",.65]
  ],(p,i,k,x,z)=>{
    const back=Math.max(-z,0), front=Math.max(z,0);
    const length=back*(long?.598:.187);
    const curl=Math.sin(k*4.21+.7);
    if(i<3){
      p.x+=x*curl*(3-i)*.012;
      p.z+=z*curl*(3-i)*.014;
      p.light*=.97+curl*.28;
    }
    if(i===0 || i===1) {
      const tooth=k%2===0;
      p.y+=.049*Math.abs(x)+.042*x-(length+.057*front)*(i?.44:1);
      if(!i) {
        p.y-=(tooth?.128:-.017)+.072*Math.sin(5.71*k);
        p.x+=.06*back+.038*curl;
        p.z-=.073*back*back;
      }
      p.z-=back*back*(i?.011:.042);
      p.light*=tooth?1.03:.6;
    }
    if(royal && i<2) {
      p.y+=back*(i?.067:.146);
      p.z+=back*back*.043;
    }
    p.v=1-i/3;
  });
}

export function figure(skeleton:THREE.Skeleton, role:string, complexion:number):THREE.BufferGeometry {
  const body=new Form(skeleton);
  const worker=role.startsWith("civilian"), woman=role==="civilian_f";
  const scout=role==="trail_scout", elder=role==="hearth_shaman", king=role==="hero_a1";
  const warrior=role==="clubman", sling=role==="rock_slinger";
  const build=warrior?1.145:woman?.89:elder?.94:scout?.982:sling?.95:1.014;
  const cloth:Finish={color:king?0x30516e:scout?0x8c4c28:sling?0x3c6764:elder?0xb85729:0x875b3e,
    dye:elder?.414:worker?.487:king?.28:.47,fabric:king?.44:1,grain:1};
  const sash:Finish={color:0x956634,dye:worker?.04:king?.46:.745,fabric:.54,grain:2};
  const tunic=worker||elder ? {...cloth,dye:woman?.411:.486,color:woman?0xb78c61:0x9d7453}
    : scout?buckskin:undefined;
  torso(body,build,tunic,woman?.856:warrior?1.064:worker?1.014:.945,complexion);
  waistcloth(body,elder?.312:woman?.46:worker?.642:king?.544:scout?.591:.688,cloth,worker,king);
  const gold:Finish={color:0xfbb449}, turquoise:Finish={color:0x38afa9};
  const paint:Finish={color:0xfff8e6,grain:6};
  const trim:Finish={color:0xffedc4,grain:7};
  if (elder || king) {
    if(king) {
      const river={color:0xfff1d8,grain:9};
      body.panel(.426,-.026,river,river);
    }
    else body.panel(.302,-.026,trim,trim);
  } else if (worker) {
    body.panel(woman?.497:.593,-.046,trim,trim);
    body.applique("trade",{color:0xfff6df,dye:-1,grain:8});
    body.edging(woman?.142:.128,woman?.092:.055,leather,{...braid,color:woman?0xe8d3af:0xc59666});
    body.carving(-.014,1.058,.175,.041,.038,braid,"Hips");
  } else if (warrior) {
    body.hide();
    body.panel(.607,-.046,{...boot,grain:1},{color:0x975833,dye:.28,grain:1,fabric:.46});
  }
  if (worker || sling || scout) {
    // A rounded pouch of stones or a split tool wrap on the left hip.
    const bag=sling?{color:0x642e1f,grain:2}:scout?{color:0xc78740,grain:2}:boot, x=sling?.26:scout?.265:.209;
    body.loft("pouch",6,[
      [scout?.687:.748,x-.013,.103,.052,.061,"Hips",leather,.53,"ThighL",.25],
      [.789,x,.109,scout?.129:.097,.104,"Hips",bag,.91,"ThighL",.19],
      [.91,x-.02,.118,.1,.09,"Hips",bag,1.1],
      [.926,x-.021,.117,scout?.047:.103,scout?.041:.095,"Hips",leather,.71],
      [.958,x-.022,.114,scout?.041:.09,scout?.045:.09,"Hips",scout?{...turquoise,grain:2}:rawhide,1.04],
      [1.022,x-.058,.062,.026,.032,"Hips",boot,.75]
    ]);
  }
  if (elder || scout || sling || king) {
    const fur=elder?ivory:king?{color:0xd8ac62,grain:3}:scout?{color:0xad926b,grain:3}:{color:0x786557,grain:3};
    mantle(body,fur,elder||scout,king);
  }
  body.sling(1,king?braid:sash,worker?.03:.041,build);
  if(king){
    body.applique("train",paint);
    body.lining();
    body.applique("collar",trim);
    for(const s of [-1,1]) {
      body.carving(s*.202,1.398,.232,.041,.067,gold);
      body.carving(s*.124,1.329,.308,.038,.053,turquoise);
    }
  } else if(elder) {
    body.applique("collar",paint);
    for(let i=-2;i<=2;i++) {
      body.carving(i*.051,1.192+Math.abs(i)*.039,.311-.037*Math.abs(i),
        .026,i?.062:.088,i%2?ivory:turquoise);
    }
    for(const s of [-1,1]) {
      body.carving(s*.201,1.367,.255,.041,.078,ivory);
      body.carving(s*.129,1.318,.302,.038,.06,s>0?turquoise:gold);
    }
  } else if(warrior) {
    body.applique("hide",paint);
    body.carving(.103,1.438,.172,.034,.055,ivory);
  } else if(sling){
    body.applique("sash",paint);
    body.edging(.163,.076,leather,{color:0xdb8241,grain:2});
    body.carving(-.063,1.055,.164,.037,.05,braid,"Hips");
    for(let i=0;i<3;i++)body.carving(.172+.066*i,.958+(i%2)*.032,.182,
      .047,.058,{color:i%2?0xa88665:0xc8beac},"Hips");
  } else if(scout) {
    body.applique("map",paint);
    body.edging(.168,.068,leather,braid);
    body.carving(-.157,1.351,.217,.031,.043,gold);
    body.carving(-.156,1.352,.204,.059,.073,turquoise);
  }
  return body.finish();
}
