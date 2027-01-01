import * as THREE from "three";

// Sculpted sections in thousandths of a bind-space metre. The head joint
// sits behind the jaw. +Z is forward and +Y points through the crown.
type Point = [x: number, y: number, z: number];
type Section = [x: number, y: number, z: number, light: number][];
type Paint = ReturnType<typeof pigment>;
function pigment(hex: number, skin = 0, hair = 0, cloth = 0, dye = 0) {
  return { color: new THREE.Color(hex), skin, hair, cloth, dye };
}

/** A rigid part of the existing head joint. Each ring follows a silhouette
 * or a change of plane. The cheeks, eyes and beard are shaped for the high
 * camera. The small wraparound face chip shares the fitted garment sheet. */
export function portrait(role:string, depth:(x:number,y:number)=>number, complexion:number, second=false):THREE.BufferGeometry {
  const elder = role === "hearth_shaman", chief = role === "hero_a1";
  const scout = role === "trail_scout", sling = role === "rock_slinger";
  const gatherer = role === "civilian_f", warrior = role === "clubman";
  const worker = role === "civilian", young = scout || gatherer;
  const beard = elder || warrior || worker || chief;
  const skin = pigment(complexion,1);
  const hair = elder ? pigment(0xd7c2a3,0,1) : pigment(young ? 0x482719 : 0x322018,0,.5);

  const hide = pigment(sling ? 0x2d2a2b : 0x50322a,0,0,.63);
  const wrap = pigment(chief?0x16385a:0x795035,0,0,.57,chief || elder ? .18 : .51);
  const ivory = pigment(0xe1c6a1), honey = pigment(0xdb9445);

  const positions: number[] = [], colors: number[] = [], faces: number[] = [];
  const surfaces: number[] = [], dye: number[] = [], uv:number[]=[];
  const complexionScale=warrior?1.056:gatherer?.942:scout?.963:elder?.985:1;
  let headwear=false;
  function vertex(x: number, y: number, z: number, p: Paint, light = 1) {
    const i = dye.length;
    if(headwear){
      // Fit existing hair, feather, hide and antlers to the new hairline.
      // Keep the tips of the antlers and scout plume at their signed heights.
      const t=THREE.MathUtils.smoothstep(y,180,360);
      const w=THREE.MathUtils.lerp(.816,1,t);
      x*=w; y*=THREE.MathUtils.lerp(.885,1,t); z*=THREE.MathUtils.lerp(.773,1,t);
    }
    positions.push(x*.001*complexionScale,y*.001,z*.001);
    if(p===hair){
      // Project hair along the comb and continue down both temples.
      // The return on the beard is darker than the outer lock.
      const u=THREE.MathUtils.clamp(.5+x/282+.076*Math.sin(.019*z+.013*y),0,1);
      const v=THREE.MathUtils.clamp(.54-y/448+.38*z/166,0,1);
      uv.push((967+43*u)/1024,(898+19*v)/1024);
    } else uv.push(1005/1024,929/1024);
    colors.push(p.color.r*light,p.color.g*light,p.color.b*light);
    surfaces.push(Math.min(1,.51+.54*light),p.skin,p.hair,p.cloth);
    dye.push(p.dye);
    return i;
  }
  // Clockwise from the nose towards the right ear, then back up the
  // opposite side. Adjacent rings share normal and animation samples.
  function ring(profile: Section, p: Paint, open = false) {
    const row: number[] = [];
    const line = open ? profile.slice(0,4) : profile;
    for (const [x,y,z,k] of line) row.push(vertex(x,y,z,p,k));
    for (let i=line.length-(open ? 1:2); i>0; i--) {
      const [x,y,z,k] = profile[i]!;
      row.push(vertex(-x,y,z,p,k));
    }
    return row;
  }
  function join(low: number[], high: number[], front = false) {
    for (let i=0; i<(front ? low.length-1:low.length); ++i) {
      const j=(i+1)%low.length;
      faces.push(low[i]!,low[j]!,high[i]!,high[i]!,low[j]!,high[j]!);
    }
  }
  function close(row: number[], tip: number, below = false) {
    for (let i=0; i<row.length; ++i) {
      const a=row[i]!, b=row[(i+1)%row.length]!;
      if (below) faces.push(tip,b,a);
      else faces.push(tip,a,b);
    }
  }
  // The three-sided cross sections roll along a plait. One ridge carries
  // a glint, with darker troughs on either side.
  function strand(p: Paint, start: Point, stations: [number,number,number,number][], end: Point) {
    let last: number[] | undefined;
    for (let i=0; i<stations.length; i++) {
      const [x,y,z,r] = stations[i]!;
      const a = stations[i-1] ?? start, b = stations[i+1] ?? end;
      const u = new THREE.Vector3(a[1]-b[1],b[0]-a[0],0).normalize();
      const v = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(u).normalize();
      const row = [
        vertex(x-r*u.x,y-r*u.y,z,p,.57),
        vertex(x+r*u.x,y+r*u.y,z,p,.83),
        vertex(x+r*v.x,y+r*v.y,z+r*v.z,p,1.62),
      ];
      if (last) join(last,row);
      else close(row,vertex(...start,p,.59),true);
      last = row;
    }
    close(last!,vertex(...end,p,.74));
  }

  // Resample the court sculpt at its changes of plane. Coordinates in
  // the weave precede each character's jaw, cheek and brow adjustments.
  const breadth=warrior?1.046:young?.896:elder?.96:1;
  const nose=elder?1.048:worker?1.012:gatherer?.935:sling?.962:.989;
  const jaw=elder?-124:warrior?(second?-21:-56):worker?(second?-54:-33):-11;
  const rows=[
    [1,.722],[17,.824],[31,.886],[41,.916],[50,.94],[79,1],[102,.99],[135,.99]
  ] as const;
  let last:number[]=[];
  let chin:number[]=[];
  for(const [h,width] of rows) {
    const row:number[]=[];
    for(let k=0;k<12;k++) {
      const j=Math.min(k,12-k);
      const side=k>6?-1:1;
      const a=[0,18,39,68,89,66,0][j]! * width;
      const x=a*side;
      const behind=j>4;
      let y=h, z=depth(x,y);
      if(behind){
        z=(j===5?-79:-111)*Math.min(1,.68+h/115);
        y+=.18*(132-h);
      } else {
        if(h===1) y+=(gatherer?.0041:.0032)*a*a;
        if(h===17) y+=.0022*a*a;
        if(h===31) y+=.0013*a*a;
        if(j<2 && h>=31 && h<=79)z*=nose;
        if(j===0 && h===50)z+=young?1:5;
        if(h===17 && j<2)z+=4;
        if(h===41 && j===0)z+=2;
        if(h===79 && j===2)z-=4;
        if(j===2 && h===102)z+=4;
        if(j===3 && h===50)z+=3;
        if(h<=24)z+=young?1:5;
      }
      const taper=.884+.116*THREE.MathUtils.smoothstep(y,39,125);
      const lamp=behind?.81:j===4?.85:h===1?.93:h===50?1.26:h===79?1.211:h===102?1.16:1.12;
      const id=vertex(x*taper*(h<=24?breadth:1),y,z,behind?hair:skin,lamp*(behind?1:young?1.13:1.07));
      // The projection ends at the ears. Only the frontal arc crosses
      // the eyelids, the rear of the skull stays on the lower margin.
      uv[2*id]=(24+132*(.5+x/178))/1024;
      uv[2*id+1]=(790+144*(behind?1:1-(h+16)/151))/1024;
      row.push(id);
    }
    if(last.length)join(last,row);
    else chin=row;
    last=row;
  }
  // A continuous ring along the underside, drawn into a beard for
  // three older members of the party. Split the beard from the face
  // so the interpolation never wipes the lower lip off a smiling jaw.
  const lower=beard?hair:skin;
  const fringe=beard?chin.map(i=>vertex(positions[i*3]!*1000/complexionScale,positions[i*3+1]!*1000,
    positions[i*3+2]!*1000,lower,.85)):chin;
  const rim=ring([[0,jaw,elder?140:beard?113:97,.96],[21,jaw+3,beard?108:90,.97],
    [39,jaw*.688,beard?91:75,.82],[52,jaw*.318,54,.89],[56,8,11,.52],
    [44,7,-42,.66],[0,8,-69,.44]],lower);
  join(rim,fringe);
  const throat=vertex(0,-12,-2,lower,.52);
  close(rim,throat,true);
  if(!beard){
    // Share the skin normals around the jaw. The projected chin turns
    // into the underside of the same patch, with no dark seam above it.
    for(const [j,i] of rim.entries()){
      uv[i*2]=uv[chin[j]!*2]!;
      uv[i*2+1]=931/1024;
    }
    uv[throat*2]=90/1024;uv[throat*2+1]=932/1024;
  }
  for(const side of [-1,1]){
    const flip=side<0;
    const ear=[vertex(81*side,35,9,skin,.76),vertex(99*side,51,-1,skin,1.11),
      vertex(99*side,88,-7,skin,1.25),vertex(83*side,93,18,skin,1.14)];
    close(ear,vertex(91*side,63,7,pigment(0x783521),.83),flip);
    if(beard) {
      const tuft=[vertex(0,22,115,hair,.77),vertex(side*26,13,106,hair,.94),
        vertex(side*37,2,105,hair,.78),vertex(side*24,27,108,hair,1.09),vertex(0,37,118,hair,.94)];
      close(tuft,vertex(side*13,28,122,hair,1.59),flip);
    }
    if(elder){
      const stroke=(h:number,ink:Paint)=>{
        const a=vertex(26*side,h,115,ink),b=vertex(66*side,h+12,80,ink),c=vertex(54*side,h-5,98,ink);
        faces.push(a,flip?b:c,flip?c:b);
      };
      stroke(54,pigment(0xb9351d));stroke(61,pigment(0x58b6a8));
    }
  }
  headwear=true;
  const parting: Section = [[0,146,132,.79],[54,157,126,.79],[95,131,99,.42],
    [118,119,56,.34],[112,43,20,.47],[93,40,-93,.43],[0,37,-119,.39]];
  const covering = sling || scout;
  const cap = covering ? hide : hair;
  const roots = ring(parting,cap);
  // Seal around the whole hairline without pulling the facial UVs
  // into the hair. The ring below the hide uses a darker return.
  const seat=last.map(i=>{
    const id=vertex(0,0,0,cap,.68);
    for(let a=0;a<3;a++)positions[id*3+a]=positions[i*3+a]!;
    return id;
  });
  join(seat,roots);
  const fall = elder ? 112 : covering ? 63 : warrior ? 43 : worker ? -19 : 0;
  const brim = ring([[0,covering ? 141:153,covering ? 187:149,.69],[64,159,147,.78],
    [110,138,111,.88],[124,111,covering ? 81:64,.49],[124,37-fall,covering || elder ? 54:3,.35],
    [114,9-fall,-89,.67],[0,17-fall,-147,.29]],cap);
  join(roots,brim);
  const ridge: Section = [[0,204,107,.68],[59,201,102,1.39],[102,182,71,.71],
    [130,156,21,1.21],[119,136,-58,.59],[89,139,-119,1.26],[0,124,-157,.53]];
  let comb: number[] | undefined;
  if (chief) {
    // A tall pale felt crown rising from a bound ochre brow.
    const hem: Section = [[0,183,151,1.09],[62,184,136,1.07],[114,173,88,1.03],[137,144,31,.94],
      [127,106,-64,.86],[93,84,-132,.74],[0,81,-176,.68]];
    const roll = ring(hem,wrap);
    join(brim,roll);
    const shoulder = ring([[0,321,42,.98],[36,322,35,.96],[61,326,11,.95],[71,327,-21,.93],
      [64,324,-81,.87],[32,318,-118,.91],[0,314,-128,.86]],ivory);
    const crest = ring([[0,401,4,1],[33,404,-6,1.07],[59,413,-27,1.08],
      [67,423,-61,.98],[54,421,-103,.92],[31,414,-125,.89],[0,410,-139,.89]],ivory);
    const gold = pigment(0xe59539);
    const border: Section = hem.map(([x,y,z,k])=>[x*.97,y+26,z*.97,k]);
    join(ring(hem,gold),ring(border,gold));
    join(ring(border,ivory),shoulder);
    strand(honey,[0,131,139],[[0,181,167,38],[0,247,143,23],[0,318,114,42]],[0,354,73]);
    strand(pigment(0x16a8ac),[0,154,186],[[0,193,201,21]],[0,225,164]);
    join(shoulder,crest);
    close(crest,vertex(0,462,-71,ivory,1.18));
  } else {
    const crown = ring(ridge,cap);
    join(brim,crown);
    if (!covering) comb = crown;
    if (covering) {
      const fold = ring([[0,216,72,.93],[44,213,71,1.03],[76,205,44,1.18],[87,199,-6,.75],
        [78,193,-70,1.19],[42,184,-114,.89],[0,173,-123,.72]],cap);
      join(crown,fold);
      close(fold,vertex(scout ? 7:-8,scout ? 229:231,scout ? -36:-22,cap,1.14));
    } else {
      // A slight off-centre part. Two raised planes split the broad
      // reflection at the crown even when it covers only a few pixels.
      const seam = vertex(-15,231,38,hair,.88);
      const nape = vertex(8,215,-88,hair,.66);
      for (const s of [-1,1]) {
        const top = vertex(52*s,226+s*5,-22+s*18,hair,1.12);
        const path = [crown[0]!,...(s>0 ? crown.slice(1,7) : crown.slice(6).reverse()),nape,seam];
        close(path,top,s<0);
      }
    }
  }
  if (worker){
    // The worker's cropped coarse locks turn back behind the ears.
    for(const s of [-1,1]) {
      strand(hair,[0,175,93],[[67*s,147,121,28],[108*s,111,73,21]],[90*s,21,26]);
      strand(hair,[80*s,146,-38],[[104*s,79,-92,37]],[88*s,-4,-78]);
    }
  }
  if (warrior || gatherer) {
    // Sweep the front lock down across the temple. Its ridge forks
    // from the part, with both ends set into the hairline.
    const tip = vertex(-110,87,86,hair,.39), root = vertex(66,182,59,hair,.47);
    const low = [vertex(-73,128,125,hair,.41),vertex(-7,153,145,hair,.36),
      vertex(33,184,112,hair,.54)];
    const wave = [vertex(-88,147,127,hair,1.26),vertex(-16,188,163,hair,1.58),
      vertex(24,212,126,hair,1.02)];
    const high = [vertex(-93,167,88,hair,.67),vertex(-35,207,107,hair,.66),
      vertex(24,229,61,hair,.82)];
    join(low,wave,true);
    join(wave,high,true);
    faces.push(tip,low[0]!,wave[0]!,tip,wave[0]!,high[0]!,
      low[2]!,root,wave[2]!,wave[2]!,root,high[2]!);
    if (warrior) {
      strand(hair,[4,198,65],[[74,175,121,34]],[114,77,79]);
      for (const s of [-1,1]) {
        strand(hair,[91*s,170,79],[[108*s,85,82,29]],[83*s,15,86]);
        strand(hair,[68*s,170,-38],[[113*s,99,-75,41],[104*s,32,-112,36]],[92*s,-83,-84]);
      }
    } else {
      // A tied knot sits high over the nape. Keep the binding distinct
      // from dark hair even on the smaller field model.
      const cord: Section = [[0,218,-4,.82],[62,215,-38,1.1],
        [61,211,-111,.81],[0,201,-146,.96]];
      const tie = ring(cord,honey);
      const knot = ring([[0,287,-5,.8],[71,281,-38,.96],
        [68,274,-122,1.28],[0,259,-159,.66]],hair);
      const binding = ring([[0,178,17,.85],[55,158,-11,.94],
        [59,148,-77,.86],[0,141,-113,.76]],wrap);
      close(binding,vertex(0,178,-78,hair,.49),true);
      join(binding,tie);
      join(ring(cord,hair),knot);
      close(knot,vertex(0,305,-74,hair,1.32));
      strand(hair,[-106,141,83],[[-118,66,70,35],[-118,-11,94,30],
        [-103,-71,123,25]],[-122,-161,113]);
    }
  }
  if (covering) {
    for (const s of [-1,1]) {
      strand(wrap,[0,144,182],[[86*s,159,134,13],[121*s,98,97,15]],[131*s,-46,35]);
    }
    // A broad turned edge with a central bone toggle makes the soft
    // hat distinct from the hair, with the plume anchored in the band.
    const band:Section=[[0,139,167,.86],[53,144,159,1.1],[99,129,115,.83],
      [128,97,66,.98],[130,79,7,.84],[99,66,-92,.74],[0,62,-147,.63]];
    const top:Section=band.map(([x,y,z,k])=>[x*1.01,y+29,z*.969,k*1.16]);
    join(ring(band,wrap),ring(top,wrap));
    strand(scout?honey:ivory,[0,125,168],[[0,155,173,22]],[0,184,162]);
    if (scout) {
      // Striped, split feather held by a painted leather band.
      const fan:Section=[[-87,171,-54,8],[-156,261,-76,51],[-187,319,-87,61],
        [-226,392,-106,45],[-257,493,-114,7]];
      const colours=[honey,pigment(0x278885),ivory,pigment(0xb4371d),ivory];
      let prior:number[]|undefined;
      for(const [i,[x,y,z,w]] of fan.entries()) {
        const ink=colours[i]!;
        const row=[vertex(x-w,y,z,ink,.811),vertex(x,y,z+21,ink,1.22),
          vertex(x+w,y,z,ink,.92),vertex(x,y,z-9,ink,.67)];
        if(prior)join(prior,row);
        prior=row;
      }
      strand(hide,[3,187,-55],[[0,151,-137,46],[13,106,-193,35],[-3,32,-214,28]],[7,-36,-250]);
      strand(hair,[-100,124,92],[[-126,45,79,25],[-99,-19,101,19]],[-73,-114,126]);
    }
  }
  if (elder) {
    // Three-tined antlers. Each continuous shaft narrows towards the
    // pale tips, with the small branches sunk into the thicker beam.
    for (const s of [-1,1]) {
      const beam = (x: number,y: number,z: number,r: number,k: number) =>
        [vertex(s*x,y,z+r,ivory,k),vertex(s*x+r*.79,y-s*r*.61,z-r*.68,ivory,k*.87),
          vertex(s*x-r*.79,y+s*r*.61,z-r*.68,ivory,k*1.05)];
      const foot = beam(77,174,12,34,.48);
      const fork = beam(144,249,-7,28,.73);
      const knee = beam(239,281,-35,23,.93);
      join(foot,fork);
      join(fork,knee);
      const tine = beam(262,337,-21,14,1.02);
      join(knee,tine);
      close(tine,vertex(250*s,389,14,ivory,1.18));
      close(beam(135,236,-5,23,.83),vertex(128*s,341,64,ivory,1.13));
      close(beam(215,269,-30,19,.92),vertex(181*s,346,-93,ivory,1.16));
      strand(hair,[24*s,198,96],[[92*s,182,119,42],[132*s,44,90,36]],[111*s,-149,78]);
      strand(hair,[70*s,188,-58],[[119*s,124,-78,34],[125*s,28,-78,49]],[136*s,-146,-82]);
      strand(honey,[0,139,139],[[72*s,160,146,19],[110*s,116,97,17]],[128*s,39,67]);
      strand(hair,[43*s,0,143],[[38*s,-73,157,30]],[6*s,-168,178]);
    }
  }

  // A second cut uses the same edge loops and skin. Keep all shared
  // hairline vertices coincident, including seams at the ears. This also
  // keeps both cuts valid under the very same distance index lists.
  if (second && !chief) {
    for (let i=0;i<dye.length;i++) {
      const x=positions[3*i]!, y=positions[3*i+1]!, z=positions[3*i+2]!;
      const behind=THREE.MathUtils.smoothstep(-z,.044,.131);
      const top=THREE.MathUtils.smoothstep(y,.12,.245);
      if (warrior || worker) {
        // A longer tied nape and swept part, or a cropped beard.
        const locks=behind*(1-top);
        positions[3*i]=x*(1+locks*.097)+top*.016;
        positions[3*i+1]=y+top*.007-locks*(warrior?.102:.081);
        positions[3*i+2]=z-locks*.052-top*.023;
      } else if (gatherer) {
        // Draw the knot back over the nape, well clear of the basket.
        const knot=THREE.MathUtils.smoothstep(y,.184,.307);
        positions[3*i+1]=y-knot*.049;
        positions[3*i+2]=z-knot*.09;
      } else if (elder) {
        positions[3*i]=x*(1+.31*top);
        positions[3*i+1]=y-top*.041;
      } else {
        positions[3*i]=x*(1+.14*top);
        positions[3*i+1]=y+(scout?.039:-.025)*top;
        positions[3*i+2]=z-(scout?.053:.113)*top;
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute("_surface",new THREE.Float32BufferAttribute(surfaces,4));
  geometry.setAttribute("_dye",new THREE.Float32BufferAttribute(dye,1));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  // Comb neighbouring planes in slightly different directions to break
  // up the broad highlight on a smooth scalp. Baked once with the rig.
  const normals = geometry.getAttribute("normal");
  const n = new THREE.Vector3(), up = new THREE.Vector3(0,1,0);
  comb?.forEach((i,j) => {
    const angle = .32*(j%2 ? 1:-1);
    n.fromBufferAttribute(normals,i).applyAxisAngle(up,angle);
    normals.setXYZ(i,n.x,n.y,n.z);
  });
  return geometry;
}
