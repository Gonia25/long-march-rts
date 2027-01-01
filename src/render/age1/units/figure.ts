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

const skin: Finish = {color:0xab6848,skin:1};
const hand: Finish = {color:0x9c5b41,skin:1};
const buckskin: Finish = {color:0x8a5636,grain:2};
const boot: Finish = {color:0x70462c,grain:2};
const gaiter: Finish = {color:0x885735,grain:5};
const sole: Finish = {color:0x35251c};
const rawhide: Finish = {color:0xb68450,grain:2};
const leather: Finish = {color:0x452d20};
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
    if(swatch===9) {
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
  sling(reverse:number, sash:Finish, thick:number) {
    this.sections.push(["strap",this.positions.length/3,3]);
    const path=[
      [-.176,1.026,.093],[-.132,1.105,.14],[-.062,1.226,.189],
      [.017,1.308,.214],[.095,1.391,.203],[.154,1.461,.148],
      [.17,1.513,.047],[.161,1.50,-.082],[.104,1.437,-.157],
      [.027,1.337,-.206],[-.071,1.221,-.19],[-.154,1.091,-.135],[-.18,1.019,-.077]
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
          x:x*reverse+t*thick*reverse,
          y:y-turn*offset*(i<6||i>8?.72:.3)+(i===6?lift:0),
          z:z+turn*(lift-offset*x*2.8),light:k===0?1.14:k<0?.57:.78,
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
      const y=[hem-.035,hem+.046,.911,1.015][i]!;
      const depth=[.262,.265,.21,.176][i]!;
      for(let k=0;k<5;k++) {
        const u=(k-2)*.5;
        const x=u*(.155-.016*i)+side*(1-i/4);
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
          x=.216+.166*side+.042*v;
          y=1.516-.326*v-.059*side+.031*Math.sin(k*2.7)*v;
          z=.093+.125*v-.044*edge;
          b="UpperArmL";
          w=.32+.37*v+.21*side;
          break;
        case "sash":
          x=-.096+side*.122-v*.077;
          y=1.013-.481*v+.05*side*v;
          z=.179+.113*v-.072*edge*edge;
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

function arms(body:Form, side:number, build:number, sleeve:Finish | undefined) {
  const handSide=side>0?"L":"R", upper="UpperArm"+handSide;
  const lower="Forearm"+handSide, fist="Hand"+handSide;
  const s=side, w=build*.899, z=s>0?.01:.02;
  // Closed grip, thumb mound, laced cuff, brachioradialis, joint,
  // biceps and the rounded cap of the deltoid. Slightly uneven forearms
  // keep the hand side distinct from the outside of the elbow.
  body.loft("arm",6,[
    [.789,.417*s,z,.017,.03,fist,hand,.54],
    [.826,.415*s,z+.023,.060,.067,fist,hand,.96],
    [.897,.397*s,z+.022,.065,.073,fist,skin,.95],
    [.922,.391*s,z,.06,.059,fist,hand,.58,lower,.29],
    [.937,.383*s,z,.066,.061,lower,rawhide,1,fist,.33],
    [1.019,.364*s,.01,.083*w,.078*w,lower,boot,1.18],
    [1.036,.36*s,.01,.086*w,.081*w,lower,rawhide,.92],
    [1.085,.347*s,.005,.093*w,.091*w,lower,skin,1.09],
    [1.158,.32*s,-.013,.074*w,.08*w,lower,skin,.8,upper,.5],
    [1.215,.30*s,-.005,.091*w,.101*w,upper,skin,.95],
    [1.293,.269*s,.004,.106*w,.115*w,upper,skin,1.12],
    [1.344,.25*s,.001,.101*w,.108*w,upper,sleeve??skin,.77],
    [1.411,.23*s,.003,.127*w,.123*w,upper,sleeve??skin,1.05,"Chest",.15],
    [1.481,.217*s,.003,.099*w,.092*w,upper,sleeve??skin,1.22,"Chest",.36],
    [1.517,.192*s,.0,.02,.023,upper,sleeve??skin,1.08,"Chest",.64]
  ],(p,i,k,x,c)=>{
    // A broad outer knuckle and flattened inner plane keep the same
    // width as the old seven-point ring with one fewer running seam.
    p.x+=.009*x;
    if(i<4 && x*s<-.45 && c>0) {p.z+=.022;p.y+=.014;}
    if(i>=7 && i<=12) {
      p.y+=x*s*.026;
      p.light*=.84+.19*x*s+.13*c;
      if(i===10) p.light*=1+.18*c;
      if(i===8) p.light*=.89-.19*c;
    }
    if(i===8) p.z-=.02*(1-c);
    if(i===2 && k===0) p.light*=.68;
    if(i<3) {
      // Squared knuckle plane facing away from the thumb.
      if (x*s>.55) { p.x=s*(i===0?.443:.469); p.light*=.87+.13*c; }
      if(i===1) p.y-=.011*c;
    }
  });
  // The opposing thumb wraps across the handle, with the palm hollow
  // left in shadow behind it. It is rigid on the existing hand joint.
  body.loft("thumb",4,[
    [.821,.383*s,z+.065,.011,.01,fist,hand,.62],
    [.86,.366*s,z+.06,.031,.038,fist,skin,1.12],
    [.908,.35*s,z+.025,.021,.018,fist,hand,.83]
  ]);
}

function legs(body:Form, side:number, build:number) {
  const suffix=side>0?"L":"R", thigh="Thigh"+suffix;
  const shin="Shin"+suffix, foot="Foot"+suffix;
  const s=side, w=build;
  // Heel, moccasin welt, instep, calf binding, patella and thigh.
  body.loft("leg",6,[
    [.008,.17*s,.03,.073,.146,foot,sole,.48],
    [.042,.17*s,.036,.1,.182,foot,leather,.87],
    [.099,.17*s,.015,.088,.149,foot,gaiter,1.16],
    [.148,.17*s,-.021,.073,.084,foot,gaiter,1,shin,.49],
    [.235,.164*s,-.023,.086,.092,shin,gaiter,1.08],
    [.337,.16*s,-.024,.106*w,.115*w,shin,gaiter,1.24],
    [.368,.159*s,-.018,.106*w,.111*w,shin,rawhide,1.08],
    [.414,.154*s,-.015,.09*w,.103*w,shin,leather,.8],
    [.485,.151*s,.016,.09*w,.105*w,shin,hand,.97,thigh,.36],
    [.548,.147*s,.021,.098*w,.112*w,thigh,skin,1.02,shin,.32],
    [.68,.14*s,.008,.117*w,.133*w,thigh,boot,.54],
    [.921,.125*s,-.006,.133*w,.138*w,thigh,leather,.68,"Hips",.49]
  ],(p,i,_k,x,c)=>{
    if (i<3) {p.x+=s*.017*c;if(i===2 && c>0)p.y-=.026*c;}
    if(i===8||i===9) {p.z+=Math.max(0,c)*.027;p.y+=x*s*.012;}
    if(i>7) p.light*=.84+.25*x*s;
    if(i>=2 && i<=5) p.v=(i-2)*.323;
  });
}

function torso(body:Form, build:number, vest:Finish | undefined, waist:number) {
  const outer=vest??{...skin,grain:4};
  // Broad upper back, recessed centre between the pectorals, full
  // shoulder girdle, dark hollows at the throat and under the arms.
  body.loft("torso",12,[
    [1.014,0,.002,.174*waist,.137,"Hips",outer,.65,"Spine",.66],
    [1.138,0,-.002,.171*waist,.147,"Spine",outer,.94],
    [1.232,0,.003,.203*build,.162,"Spine",outer,.89,"Chest",.79],
    [1.287,0,.014,.228*build,.17,"Chest",outer,.76],
    [1.345,0,.01,.255*build,.182,"Chest",outer,1.06],
    [1.414,0,.003,.262*build,.169,"Chest",outer,1.115],
    [1.466,0,-.005,.221*build,.135,"Chest",outer,1.01],
    [1.507,0,-.006,.111,.104,"Chest",outer,.82,"Neck",.25],
    [1.535,0,.003,.09,.087,"Neck",skin,.72],
    [1.631,0,.009,.083,.081,"Head",hand,.57,"Neck",.43]
  ],(p,row,_k,x,z)=>{
    const i=row+1;
    if (i<2 || i>8) return;
    const inside=1-Math.abs(x), mid=inside**6;
    if(z>0){
      const swell=1-mid;
      if(i===5||i===6) {
        p.z+=swell*z*.028-mid*.012;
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
    p.light*=1-.44*Math.abs(x)**4;
    const strap=Math.abs(p.x-(p.y-1.29)*.843);
    p.light*=.55+.45*THREE.MathUtils.smoothstep(strap,.04,.119);
  });
}

function waistcloth(body:Form, hem:number, cloth:Finish, worker:boolean, royal:boolean) {
  // The skirt is pinned at the belt, then picks up the movement of
  // the corresponding thigh. Uneven pleats and the inset lining read
  // in silhouette even at a three-quarter rear view.
  const sweep=hem<.6?.347:.29;
  const trim=royal?braid:worker?rawhide:leather;
  body.loft("hem",14,[
    [hem+.017,0,0,sweep-.036,.206,"Hips",leather,.43,"Thigh",.57],
    [hem,0,0,sweep,.237,"Hips",trim,.91,"Thigh",.57],
    [hem+.048,0,.001,sweep-.006,.234,"Hips",cloth,1,"Thigh",.53],
    [.906,0,-.007,.262,.197,"Hips",cloth,1.07,"Thigh",.16],
    [1.014,0,-.002,.208,.165,"Hips",cloth,.64],
    [1.025,0,-.003,.205,.159,"Hips",leather,.56,"Spine",.26]
  ],(p,i,k,x,z)=>{
    if(i===5)return;
    const ridge=k%2===0;
    if(i<=2){
      p.y+=.032*Math.sin(k*4.2)+.054*Math.abs(x)-.063*Math.max(0,z)**3;
      if(!worker && !royal) p.y-=.03*x+.036*Math.max(0,-z);
      p.x+=x*(ridge?.01:-.019);
      p.z+=z*(ridge?.018:-.013);
    }
    p.light*=ridge?1.13:.46;
    p.v=[.99,.97,.84,.3,.091,.02][i]!;
  });
  body.loft("belt",8,[
    [.974,0,0,.213,.181,"Hips",leather,.69,"Spine",.18],
    [.998,0,0,.217,.181,"Hips",royal?braid:boot,1.17,"Spine",.27],
    [1.057,0,0,.207,.169,"Spine",royal?rawhide:boot,.96,"Hips",.36],
    [1.074,0,0,.198,.16,"Spine",royal?ivory:rawhide,1.06,"Hips",.28]
  ],(p,_i,_k,x,z)=>{p.y+=x*.024-.009*z;});
}

function mantle(body:Form, fur:Finish, long:boolean, royal:boolean) {
  // Split feathered tips hang clear of the upper arms. The long
  // back panels follow the spine on the run and settle over the hips.
  body.loft("mantle",22,[
    [1.344,0,0,.345,.26,"Chest",fur,.88,"Spine",long?.32:.085],
    [1.388,0,0,.331,.23,"Chest",fur,.95],
    [1.505,0,-.009,.247,.19,"Chest",fur,1.25],
    [1.558,0,0,.111,.113,"Neck",fur,.8,"Chest",.65]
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

export function figure(skeleton:THREE.Skeleton, role:string):THREE.BufferGeometry {
  const body=new Form(skeleton);
  const worker=role.startsWith("civilian"), woman=role==="civilian_f";
  const scout=role==="trail_scout", elder=role==="hearth_shaman", king=role==="hero_a1";
  const warrior=role==="clubman", sling=role==="rock_slinger";
  const build=king?1.046:warrior?1.023:woman?.786:elder?.86:scout?.902:sling?.915:.935;
  const cloth:Finish={color:king?0x30516e:scout?0x8c4c28:sling?0x3c6764:elder?0xb85729:0x875b3e,
    dye:elder?.43:worker?.68:king?.28:.573,fabric:king?.44:1,grain:1};
  const sash:Finish={color:0x956634,dye:worker?.04:king?.46:.745,fabric:.54,grain:2};
  const tunic=worker||elder ? {...cloth,dye:woman?.577:.687,color:woman?0x9c8569:0x836650}
    : scout?buckskin:undefined;
  for (const side of [-1,1]) {
    legs(body,side,build);
    arms(body,side,build,tunic);
    if ((warrior||king) && side===1) {
      // Wrapped biceps on the unarmed side.
      body.loft("band",7,[
        [1.272,.278,.006,.103,.115,"UpperArmL",leather,.72],
        [1.309,.267,.004,.108,.119,"UpperArmL",sash,1.2],
        [1.323,.261,.003,.103,.116,"UpperArmL",rawhide,.9]
      ],(p,_i,_k,x)=>{p.y+=x*.027;});
    }
  }
  torso(body,build,tunic,woman?.855:.977);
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
  } else if (warrior) {
    body.panel(.607,-.046,boot,{color:0x975833,dye:.28,grain:1,fabric:.46});
  }
  if (worker || sling || scout) {
    // A rounded pouch of stones or a split tool wrap on the left hip.
    const bag=sling?{color:0x642e1f,grain:2}:scout?{color:0xc78740,grain:2}:boot, x=sling?.26:scout?.265:.209;
    body.loft("pouch",6,[
      [scout?.687:.748,x-.013,.103,.052,.061,"Hips",leather,.53,"ThighL",.25],
      [.789,x,.109,scout?.129:.097,.104,"Hips",bag,.91,"ThighL",.19],
      [.91,x-.02,.118,.1,.09,"Hips",bag,1.1],
      [.926,x-.021,.117,scout?.047:.103,scout?.041:.095,"Hips",leather,.71],
      [.958,x-.022,.114,scout?.041:.09,scout?.045:.09,"Hips",scout?turquoise:rawhide,1.04],
      [1.022,x-.058,.062,.026,.032,"Hips",boot,.75]
    ]);
  }
  if (elder || scout || sling || king) {
    const fur=elder?ivory:king?{color:0xd8ac62,grain:3}:scout?{color:0xad926b,grain:3}:{color:0x786557,grain:3};
    mantle(body,fur,elder||scout,king);
  }
  body.sling(1,king?braid:sash,worker?.034:.054);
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
    for(const s of [-1,1]) {
      body.carving(s*.201,1.367,.255,.041,.078,ivory);
      body.carving(s*.129,1.318,.302,.038,.06,s>0?turquoise:gold);
    }
  } else if(warrior) {
    body.applique("hide",paint);
    body.carving(.104,1.44,.189,.041,.083,ivory);
  } else if(sling){
    body.applique("sash",paint);
    for(let i=0;i<3;i++)body.carving(.172+.066*i,.958+(i%2)*.032,.182,
      .047,.058,{color:i%2?0xa88665:0xc8beac},"Hips");
  } else if(scout) {
    body.applique("map",paint);
    body.carving(-.156,1.352,.204,.059,.073,turquoise);
  }
  return body.finish();
}
