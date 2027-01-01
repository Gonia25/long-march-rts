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
 * camera. All shading stays on the vertices, including the shaded sockets. */
export function portrait(role: string, second=false): THREE.BufferGeometry {
  const elder = role === "hearth_shaman", chief = role === "hero_a1";
  const scout = role === "trail_scout", sling = role === "rock_slinger";
  const gatherer = role === "civilian_f", warrior = role === "clubman";
  const worker = role === "civilian", young = scout || gatherer;
  const beard = elder || warrior || worker || chief;
  const skin = pigment(0xbf7853,1), mouth = pigment(0x783725,.54);
  const hair = elder ? pigment(0xd7c2a3,0,1) : pigment(young ? 0x321f19 : 0x271a15,0,.5);
  const brow = elder ? pigment(0xc6b192) : pigment(0x311c15,0,.5);
  const socket = pigment(0x743722), eye = pigment(0x191416), sclera = pigment(0xead2b8);
  const hide = pigment(sling ? 0x2d2a2b : 0x50322a,0,0,.63);
  const wrap = pigment(chief?0x16385a:0x795035,0,0,.57,chief || elder ? .18 : .51);
  const ivory = pigment(0xe1c6a1), honey = pigment(0xdb9445);

  const positions: number[] = [], colors: number[] = [], faces: number[] = [];
  const surfaces: number[] = [], dye: number[] = [];
  function vertex(x: number, y: number, z: number, p: Paint, light = 1) {
    const i = dye.length;
    positions.push(x*.001,y*.001,z*.001);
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

  const front = (row: number[]) => [...row.slice(-3),...row.slice(0,4)];
  const jaw = young ? 67 : warrior ? 98 : 85;
  const point = elder ? (second?-144:-180) : warrior ? (second?-38:-108) : beard ? (worker&&second?-101:-64) : -54;
  const lower = beard ? hair : skin;
  const chin = ring([[0,point,elder ? 173:126,.91],[elder ? 24:young ? 29:42,point+8,elder ? 157:113,.96],
    [jaw,elder ? -72:young ? -21:-34,76,.82],[100,-9,9,.64],[74,3,-76,.38],[0,7,-108,.36]],lower);
  close(chin,vertex(0,-51,-31,lower,.35),true);
  const jawline: Section = [[0,5,147,.94],[43,beard ? 14:5,135,.83],[young ? 79:89,beard ? 39:16,102,.59],
    [112,43,20,.51],[93,40,-93,.46],[0,37,-119,.38]];
  const lip = ring(jawline,skin,beard);
  if (beard) {
    const fringe = ring(jawline,hair);
    if (elder || warrior) {
      const sweep = ring([[0,second&&warrior?-13:-36,second&&warrior?155:169,1.4],[57,second&&warrior?-18:-31,147,1.05],[97,-8,95,1.08],
        [111,6,17,.72]],hair,true);
      join(front(chin),front(sweep),true);
      join(front(sweep),front(fringe),true);
      join(chin.slice(3,8),fringe.slice(3,8),true);
      // Finish the beard against the unbroken underside of the jaw.
      faces.push(chin[3]!,fringe[3]!,sweep[3]!,chin[7]!,sweep[4]!,fringe[7]!);
    } else join(chin,fringe);
  } else join(chin,lip);
  // The exposed part of the face ends at the temples. The nape is
  // continuous with the hair or hood, without a second skull inside it.
  const cheeks = front(ring([[0,43,138,.78],[43,48,136,.95],[young ? 85:89,57,119,1.32],
    [young ? 112:119,61,40,.8]],skin,true));
  const brows = front(ring([[0,98,149,.85],[45,104,149,1.16],[91,110,118,.92],
    [116,100,56,.68]],skin,true));
  const parting: Section = [[0,144,132,.79],[54,157,126,.79],[95,131,99,.42],
    [118,119,56,.34],[112,43,20,.47],[93,40,-93,.43],[0,37,-119,.39]];
  const start = front(lip), end = front(ring(parting,skin,true));
  join(start,cheeks,true);
  join(cheeks,brows,true);
  join(brows,end,true);
  faces.push(start[6]!,end[6]!,cheeks[6]!,cheeks[6]!,end[6]!,brows[6]!,
    start[0]!,cheeks[0]!,end[0]!,cheeks[0]!,brows[0]!,end[0]!);

  if(elder) {
    const ochre=pigment(0xbb3b22), chalk=pigment(0x52caaf);
    for(const s of [-1,1]){
      const cheek=[vertex(s*31,53,147,ochre),vertex(s*94,73,125,ochre),vertex(s*71,37,136,ochre)];
      const line=[vertex(s*38,50,148,chalk),vertex(s*87,64,130,chalk),vertex(s*59,52,146,chalk)];
      faces.push(...(s>0?cheek.reverse():cheek),...(s>0?line.reverse():line));
    }
  }
  // Model a dark upper lid sunk below the brow. A lighter wedge at
  // either end of the iris opens the eyes without white pinpoints.
  for (const s of [-1,1]) {
    const inner = vertex(15*s,young ? 83:77,148,socket,.57);
    const lid = vertex(45*s,83,151,eye,.43);
    const corner = vertex(80*s,87,127,socket,.58);
    const iris = vertex((elder ? 46:39)*s,70,152,eye,.39);
    const pupil = elder ? iris : vertex(53*s,72,148,eye,.42);
    const light = vertex(27*s,71,147,sclera,.94);
    const outer = vertex(66*s,75,139,sclera,.97);
    const ridge = vertex(18*s,young ? 94:89,151,brow,.78);
    const forehead = vertex(52*s,young ? 100:104,154,brow,.98);
    const arch = vertex(91*s,young ? 92:98,119,brow,.55);
    const tri = (a: number,b: number,c: number) => s>0 ? faces.push(a,b,c) : faces.push(a,c,b);
    tri(inner,light,lid); tri(lid,light,iris);
    if (!elder) tri(lid,iris,pupil);
    tri(lid,pupil,outer); tri(lid,outer,corner);
    tri(inner,lid,ridge); tri(ridge,lid,forehead); tri(lid,corner,forehead); tri(forehead,corner,arch);
    if (worker || gatherer || chief) {
      const high = vertex(137*s,85,35,skin,1.06);
      const bridge = vertex(116*s,66,54,skin,1);
      const lobe = vertex(123*s,32,39,skin,.9);
      const fold = vertex(131*s,58,41,mouth,.95);
      tri(bridge,lobe,fold); tri(bridge,fold,high);
      const back = vertex(123*s,69,8,skin,.64);
      tri(high,fold,back); tri(fold,lobe,back);
    }
  }
  const nose = [vertex(0,118,138,skin,.95),vertex(-21,35,135,skin,.92),
    vertex(0,24,143,mouth,.79),vertex(21,35,135,skin,.92)];
  close(nose,vertex(0,42,young ? 166:elder ? 181:175,skin,1.31));
  const upper = vertex(0,9,153,mouth,.89), line = vertex(0,1,155,eye,.64);
  const bottom = elder ? line : vertex(0,-8,beard ? 156:148,beard ? hair:mouth,1.06);
  for (const s of [-1,1]) {
    const corner = vertex(32*s,2,140,mouth,.54);
    if (s>0) faces.push(line,corner,upper);
    else faces.push(line,upper,corner);
    if (!elder) {
      if (s>0) faces.push(line,bottom,corner);
      else faces.push(line,corner,bottom);
    }
    if (beard) {
      const lipTuft = [vertex(0,11,151,hair,.48),vertex(37*s,2,151,hair,.62),
        vertex(64*s,-14,139,hair,.55),vertex(53*s,15,129,hair,.71),
        vertex(20*s,26,142,hair,.84)];
      close(lipTuft,vertex(24*s,14,163,hair,1.52),s<0);
    }
  }

  const covering = sling || scout;
  const cap = covering ? hide : hair;
  const roots = ring(parting,cap);
  const fall = elder ? 112 : covering ? 76 : warrior ? 43 : worker ? -29 : 0;
  const brim = ring([[0,covering ? 141:153,covering ? 187:149,.69],[64,159,147,.78],
    [110,138,111,.88],[124,111,covering ? 81:64,.49],[124,37-fall,covering || elder ? 54:3,.35],
    [114,9-fall,-89,.67],[0,17-fall,-147,.29]],cap);
  join(roots,brim);
  const ridge: Section = [[0,207,107,.18],[59,209,115,1.69],[102,182,71,.21],
    [134,156,21,1.43],[116,128,-58,.24],[93,136,-129,1.65],[0,117,-161,.19]];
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
      close(crown,vertex(scout ? 7:-19,scout ? 227:251,scout ? -76:-12,cap,1.14));
    } else {
      // A slight off-centre part. Two raised planes split the broad
      // reflection at the crown even when it covers only a few pixels.
      const seam = vertex(-16,224,42,hair,.14);
      const nape = vertex(12,203,-95,hair,.23);
      for (const s of [-1,1]) {
        const top = vertex(59*s,237+s*7,-24+s*19,hair,1.37);
        const path = [crown[0]!,...(s>0 ? crown.slice(1,7) : crown.slice(6).reverse()),nape,seam];
        close(path,top,s<0);
      }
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
      const cord: Section = [[0,248,-13,.82],[65,246,-48,1.1],
        [61,241,-122,.81],[0,241,-159,.96]];
      const tie = ring(cord,honey);
      const knot = ring([[0,302,-7,.8],[77,303,-43,.96],
        [74,302,-126,1.28],[0,288,-174,.66]],hair);
      const binding = ring([[0,227,-22,.91],[55,224,-49,.94],
        [56,220,-120,.86],[0,212,-157,.76]],wrap);
      close(binding,vertex(0,178,-78,hair,.49),true);
      join(binding,tie);
      join(ring(cord,hair),knot);
      close(knot,vertex(0,331,-79,hair,1.32));
      strand(hair,[-106,141,83],[[-118,66,70,35],[-118,-11,94,30],
        [-103,-71,123,25]],[-122,-161,113]);
    }
  }
  if (covering) {
    for (const s of [-1,1]) {
      strand(wrap,[0,144,182],[[86*s,159,134,13],[121*s,98,97,15]],[131*s,-46,35]);
    }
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
      strand(hair,[43*s,0,143],[[38*s,-73,157,30]],[6*s,-213,178]);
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
        positions[3*i]=x*(1+locks*.097)+top*.032;
        positions[3*i+1]=y+top*.026-locks*(warrior?.102:.081);
        positions[3*i+2]=z-locks*.052-top*.044;
      } else if (gatherer) {
        // Draw the knot back over the nape, well clear of the basket.
        const knot=THREE.MathUtils.smoothstep(y,.215,.301);
        positions[3*i+1]=y-knot*.074;
        positions[3*i+2]=z-knot*.119;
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
