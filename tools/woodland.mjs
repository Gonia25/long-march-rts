/**
 * Generate the Hearth Age woodland textures. Run node tools/woodland.mjs at the
 * repository root. This is an offline bake, never imported into the game.
 *
 * A branch skeleton supports clusters of folded leaves, sprays of needles or
 * ripe fruit. A small orthographic rasterizer bakes lighting and cast shadows
 * to an atlas, allowing a whole tree to render in just two triangles.
 */
import { Vector3 } from "three";
import sharp from "sharp";
import { join } from "node:path";

const v = (x, y, z) => new Vector3(x, y, z);
const up = v(0, 1, 0), side = v(1, 0, 0);
const { PI, sin, cos } = Math;
const offset = (p, dir, len) => p.clone().addScaledVector(dir, len);
const polar = (a, r, h) => v(r * sin(a), h, r * cos(a));
const cross = (a, b) => new Vector3().crossVectors(a, b).normalize();
const tint = (c, l) => c.map(a => a * l);
const clamp = t => Math.max(0, Math.min(1, t));
const tm = 2.39996323; // golden angle
function model(id, shrub, plant = false) {
  let seed = 5393 + id * 103 + Number(shrub);
  function r(min = 0, max = 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return min + seed / 4294967296 * (max - min);
  }
  const faces = [];
  function face(a, b, c, color, type = 0) {
    faces.push({ a, b, c, color, type });
  }
  const birch = !shrub && id === 2;
  const bark = birch ? [193, 184, 159] : [108, 78, 51];
  function branch(a, b, bottom, top, count = 5, light = 1, pigment = bark) {
    const dir = b.clone().sub(a).normalize();
    const u = cross(dir, Math.abs(dir.x) < .96 ? side : up), w = cross(dir, u);
    let p, q;
    for (let i = 0; i <= count; i++) {
      const t = 2 * PI * i / count;
      const normal = offset(u.clone().multiplyScalar(cos(t)), w, sin(t));
      const f = offset(a, normal, bottom), g = offset(b, normal, top);
      if (i > 0) {
        const c = tint(pigment, light * (birch && r() < .18 ? .31 : r(.62, 1.15)));
        face(p, f, g, c);
        face(p, g, q, tint(c, 1.1));
      }
      p = f;
      q = g;
    }
  }

  // A central vein, two leaf halves with independent normals, and a
  // brighter, thinner tip. Shorter, thinner leaves form evergreen sprays.
  function leaf(a, dir, length, breadth, pigment) {
    const reach = dir.clone().normalize().multiplyScalar(length);
    const b = a.clone().add(reach);
    const s = cross(reach, up).multiplyScalar(breadth);
    const h = offset(a, reach, .44);
    const fold = offset(h, up, breadth * .45);
    const c = tint(pigment, r(.74, 1.18));
    for (const sign of [-1, 1]) {
      const edge = offset(h, s, sign);
      face(a, edge, fold, tint(c, .83), 1);
      face(b, edge, fold, c, 1);
    }
  }
  // Polygon rings give the wet skin a small, rounded specular highlight.
  function fruit(center, size) {
    const c = tint([226, 36, 25], r(.84, 1.15));
    let prior;
    for (let i = -3; i <= 3; i++) {
      const ring = Array.from({ length: 10 }, (_, j) =>
        polar(j * PI / 5, size * cos(i * PI / 6), size * sin(i * PI / 6)).add(center));
      if (prior) {
        for (let j = 0; j < ring.length; j++) {
          const k = (j + 1) % ring.length;
          face(prior[j], prior[k], ring[k], c, 2);
          face(prior[j], ring[k], ring[j], c, 2);
        }
      }
      prior = ring;
    }
  }
  function tuft(origin, radius, pigment) {
    for (let i = 0; i < (shrub ? 15 : 21); i++) {
      const a = i * tm + r(-.43, .43);
      const dir = polar(a, r(.6, 1), r(-.36, 1.4)).normalize();
      const tip = offset(origin, dir, r(.45, .96) * radius);
      const twig = radius * .031;
      branch(origin, tip, twig, twig * .3, 3);
      const shade = tint(pigment, r(.77, 1.12));
      const count = shrub ? 6 : 11;
      for (let k = 0; k < count; k++) {
        const t = .16 + .84 * (k + 1) / count;
        const p = origin.clone().lerp(tip, t);
        const turn = a + (k === count - 1 ? 0 : (k % 2 ? 1 : -1) * r(.5, 1.34));
        const l = r(.27, .49) * radius;
        leaf(p, polar(turn, 1, r(-1.35, .59)), l, l * r(.229, .378), tint(shade, .78 + t * .38));
      }
    }
  }

  if (plant) {
    // Grass and wildflowers, ferns, then marginal plants along the river.
    // Four related silhouettes per habitat. Folded blades curl towards the
    // ground, while fern blades grow in opposing pairs along a curved stem.
    const fern = id >= 4 && id < 8, marsh = id >= 8;
    const variety = id % 4;
    const olive = [125, 146, 58], green = [88, 123, 43], gold = [190, 166, 80];
    const pigment = [gold, olive, green, olive][variety];
    const short = fern ? .38 : 1;
    for (let i = 0; i < (fern ? 23 : marsh ? 82 : 196); i++) {
      const a = i * tm + r(-.32, .32);
      const t = Math.sqrt(r());
      const base = polar(a, (marsh ? .13 : .21) * t * short, -.016);
      const dir = a + r(-.74, .74);
      const width = r(.009, .021) * (marsh ? 1.37 : 1);
      const length = r(.44, .75) * (marsh ? 1.22 : .65) * short;
      const reach = r(.067, .28) * t;
      const color = tint(r() < .73 ? pigment : r() < .53 ? green : olive, r(.67, 1.3));
      const out = polar(dir + PI / 2, width, 0);
      const point = q => base.clone().add(polar(dir, reach*q*q, length*q*(1 - .68*t*t*q)));
      for (let j = 0; j < 5; j++) {
        const left = point(j / 5), right = point((j+1) / 5);
        const c = tint(color, .45 + .22 * j);
        face(left, right, offset(left, out, 1-j/5), c, 1);
        face(right, offset(right, out, 1-(j+1)/5), offset(left, out, 1-j/5), c, 1);
      }
    }
    function blossom(center, white, size) {
      const n = white ? 9 : 6;
      for (let i = 0; i < n; i++) {
        const dir = polar(2 * PI * i / n, 1, r(.13, .52));
        leaf(center, dir, size, size*.38, white ? [255, 246, 232] : [255, 182, 38]);
      }
      branch(center, offset(center, up, size*.48), size*.48, size*.28, 8, 1.3, [249, 160, 30]);
    }
    if (fern) {
      // An occasional stand of pale violet woodland flowers rises through
      // the bracken. The racemes gradually lighten towards the sunlit tips.
      if (variety === 3) {
        for (let i = 0; i < 6; i++) {
          const base = polar(i*tm, r(.01,.13), 0);
          const tip = base.clone().add(polar(i*tm, r(.05,.17), r(.51,.76)));
          branch(base,tip,.01,.004,4,1,green);
          for (let j = 0; j < 17; j++) {
            const t = j/17;
            const p = tip.clone().lerp(base, .36*(1-t));
            const color = [118 + 101*t, 92 + 99*t, 214 + 40*t];
            const d = polar(j*tm, 1, .52);
            leaf(p,d,.081 - .031*t,.034,color);
            leaf(p,offset(d,up,-.81),.072 - .025*t,.031,tint(color,.83));
          }
        }
      }
      for (let i = 0; i < 13; i++) {
        const t = (i+.5) / 13;
        const a = i * tm + r(-.4, .4);
        const bend = r(.72, 1.03);
        const height = r(.45, .68) * (1 - .49*t);
        const reach = .091 + .4 * t;
        const color = tint(variety === 0 ? [149, 143, 49] : variety === 2 ? green : olive, r(.85, 1.26));
        const point = q => polar(a, reach*q*(.51+.49*q), height*q*(2-bend*q*(.68+.72*t)));
        for (let k = 0; k < 15; k++) {
          const q = k/15;
          const root = point(q);
          branch(root, point((k+1)/15), .007, .005, 4, .94, color);
          if (q < .16) continue;
          for (const sign of [-1, 1]) {
            const dir = polar(a+sign*r(.83, 1.29), 1, r(-.27, .33));
            const l = .075 * sin(q*PI)**.63 + .018;
            leaf(root, dir, l, l*(variety === 3 ? .49 : .24), tint(color,.61 + q*.69));
          }
        }
      }
    } else if (marsh) {
      for (let i = 0; i < (variety === 1 ? 12 : 5); i++) {
        const root = polar(i*tm, r(.06, .16), 0);
        const tip = root.clone().add(polar(i*tm, r(.01, .094), r(.61, .83)));
        branch(root, tip, .009, .005, 4, 1, olive);
        if (variety === 1) {
          for (let j = 0; j < 12; j++) {
            leaf(tip.clone().lerp(root, j*.008), polar(j*tm, 1, 2), .096, .008, gold);
          }
        } else if (variety === 3) {
          blossom(tip, false, .062);
        } else {
          const end = tip.clone().lerp(root, -.19);
          branch(tip, end, .028, .023, 9, 1.23, [112, 62, 32]);
          branch(end, offset(end, up, .045), .004, .003, 5, 1.3, gold);
        }
      }
    } else if (variety >= 2) {
      for (let i = 0; i < 10; i++) {
        const root = polar(i*tm, r(.08, .23), 0);
        const tip = root.clone().add(polar(i*tm, r(.018, .15), r(.27, .56)));
        branch(root, tip, .008, .005, 4, 1, olive);
        for (let j = 1; j < 6; j++) {
          leaf(tip.clone().lerp(root, j*.14), polar(j*tm, 1, r(.08, .72)), .112, .039, green);
        }
        blossom(tip, variety === 2, r(.039, .071));
      }
    }
    return faces;
  }
  if (shrub) {
    const base = v(0, 0, 0);
    for (let i = 0; i < 24; i++) {
      const t = Math.sqrt((i + 1) / 24);
      const pos = polar(i * tm, t * .337, .45 - .23 * t ** 3 + r(-.055, .016));
      branch(base, pos, .012, .008);
      tuft(pos, r(.124, .161), i % 2 ? [104, 127, 46] : [116, 131, 47]);
    }
    for (let i = 0; i < 23; i++) {
      const t = Math.sqrt((i + .5) / 23);
      const pos = polar(tm * i + id, .397 * t, .604 - .286 * t ** 2 + r(-.046, .032));
      const size = r(.018, .031);
      fruit(pos, size);
      if (i % 3) fruit(pos.add(polar(i * tm, size * 1.77, -size)), size * .82);
    }
    return faces;
  }

  const pine = id > 3, trunk = [ .14, .199, .094, .168, .106, .11 ][id];
  const height = [3.07, 2.57, 3.67, 3.11, 4.12, 3.83][id];
  const girth = [.98, 1.28, .748, 1.09, .912, 1.02][id];
  const pigments = [
    [107, 139, 54], [159, 128, 46], [144, 158, 73], [91, 118, 52], [55, 96, 69], [87, 107, 56],
  ];
  const leaves = pigments[id];
  const bend = [.121,.18,.059,.113,.025,.032][id];
  const lean = [-.1,.19,-.32,.05,.024,-.091][id];
  const trunkAt = t => v(sin(t * 7)*bend + t*t*lean, t * height, t * .087);
  for (let i = 0; i < 13; i++) {
    const elbow = polar(tm * i, trunk * 1.35, .096);
    branch(trunkAt(r(.065, .174)), elbow, trunk * .56, trunk * .34);
    branch(elbow, polar(tm * i + r(-.73, .73), trunk * r(1.82, 2.97), -.009), trunk * .365, .012);
  }
  const radius = t => trunk * (1.04 - t * .94 + .38 * Math.exp(-t * 13));
  const parts = 17;
  for (let i = 0; i < parts; i++) {
    const s = i / parts, t = (i + 1) / parts;
    branch(trunkAt(s), trunkAt(t), radius(s), radius(t), 13);
  }

  if (id === 1) {
    // Broad old oak with visible elbows and an open, irregular canopy.
    // Each bough has a different sun-facing cluster of ochre and green.
    for (let i=0; i<10; i++) {
      const t = i/10, a = i*tm + .32;
      const origin = trunkAt(.25 + .46*t);
      const reach = girth*(1.16-.74*t)*r(.74,1.);
      const elbow = origin.clone().add(polar(a,reach*.49,r(.26,.64)));
      const fork = elbow.clone().add(polar(a+.34,reach*.36,r(.25,.48)));
      branch(origin,elbow,.116-.052*t,.071-.032*t,7);
      branch(elbow,fork,.083-.036*t,.052-.028*t,6);
      const color = [119+54*t, 119+18*t, 42+11*t];
      for (let j=-2; j<=2; j++) {
        const origin = j === -2 ? elbow : fork;
        const end = origin.clone().add(polar(a+j*.772, r(.16,.462), r(.17,.57)));
        branch(origin,end,.045,.011,4);
        tuft(end,r(.294,.447),tint(color,r(.85,1.12)));
      }
    }
    tuft(trunkAt(1),.385,leaves);
  } else if (!pine) {
    const spread = [.354, .373, .294, .39][id];
    const branches = birch ? 14 : 17;
    for (let i = 0; i < branches; i++) {
      const t = (i + 1) / (branches+1);
      const start = trunkAt(.329 + .561 * t);
      const len = r(.7, 1.02) * girth * Math.sqrt(1 - t ** 2);
      const a = tm * i + r(-.21, .21);
      const middle = start.clone().add(polar(a, len * .53, r(.22, .45)));
      branch(start, middle, trunk * .45, .034);
      for (let j = -1; j <= 1; j++) {
        const dir = a + j * r(.67, 1.21);
        const tip = middle.clone().add(polar(dir, len * .57, birch ? r(-.19,.51) : r(.035, .55)));
        branch(middle, tip, .035, .017);
        tuft(tip, spread * r(.83, 1.23), leaves);
      }
    }
    tuft(trunkAt(1), spread, leaves);
  } else {
    // Whorls with drooping tips. Branches shorten towards the leader.
    for (let k = 0; k < 10; k++) {
      const t = (.65 + k) / 10;
      const origin = trunkAt(id===5 ? .402+.61*t : .277+.731*t);
      const breadth = girth * (1.095 - t ** 1.16);
      for (let j = 0; j < 7; j++) {
        if (id === 5 && k < 5 && r() < .28) continue;
        const a = k * tm + j * .898 + r(-.126, .126);
        const end = origin.clone().add(polar(a, breadth * r(.86, 1.19), r(-.31, -.09) * breadth));
        branch(origin, end, .026, .007);
        const pigment = tint(leaves, r(.83, 1.14) * (.79 + t * .35));
        for (let l = 0; l < 13; l++) {
          const s = (l + .4) / 13;
          const root = origin.clone().lerp(end, s);
          const turn = a + (l % 2 ? 1 : -1) * r(.6, 1.22);
          const reach = (.073 + .28 * breadth) * (1 - s * .55);
          const spray = root.clone().add(polar(turn, reach, reach * r(-.16, .43)));
          for (let n = 0; n < 16; n++) {
            const p = root.clone().lerp(spray, n / 16);
            const theta = turn + (n % 2 ? .72 : -.72);
            const len = r(.043, .137);
            leaf(p, polar(theta, 1, r(-.95, .15)), len, len * .21, pigment);
          }
        }
      }
    }
  }
  return faces;
}

// Render depth from sun and eye. A tiny PCF filter keeps leaves casting
// distinct shadows, with a little sky light transmitted into the understory.
const sun = v(-.87, .97, .175).normalize();
const eye = v(0, .60, .80);
function basis(look, center, width, n) {
  const horizontal = cross(up, look);
  const vertical = cross(horizontal, look);
  const scale = n / width;
  return p => ({
    x: .5 * n + p.dot(horizontal) * scale,
    y: center * n + p.dot(vertical) * scale,
    z: p.dot(look),
  });
}

function render(faces, width, shrub, n) {
  const depth = new Float32Array(n * n);
  const buffer = Buffer.alloc(n * n * 4);
  // Enforce a transparent gutter at all mip levels. Keep every trunk and
  // berry stem registered to its rooted position in the in-game card.
  const center = shrub ? .807 : .805;
  let span = width;
  for (const {a,b,c} of faces) for (const p of [a,b,c]) {
    const h = p.y * eye.z - p.z * eye.y;
    span = Math.max(span, Math.abs(p.x) / .452, h / (center - .05), -h / (.958 - center));
  }
  const view = basis(eye, center, span, n);
  const light = basis(sun, .806, span * 1.3, n);
  const half = sun.clone().add(eye).normalize();
  const bias = 1.47 * width / n;
  for (const f of faces) {
    f.u = light(f.a);
    f.v = light(f.b);
    f.w = light(f.c);
  }
  let shadows;
  for (const key of [true, false]) {
    depth.fill(-Infinity);
    for (const f of faces) {
      const a = key ? f.u : view(f.a), b = key ? f.v : view(f.b), c = key ? f.w : view(f.c);
      const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)));
      const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
      const x1 = Math.min(n - 1, Math.floor(Math.max(a.x, b.x, c.x)));
      const y1 = Math.min(n - 1, Math.floor(Math.max(a.y, b.y, c.y)));
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (Math.abs(area) < .001 || x1 < x0 || y1 < y0) continue;
      const normal = cross(f.b.clone().sub(f.a), f.c.clone().sub(f.a));
      if (normal.dot(eye) < 0) normal.negate();
      const diffuse = normal.dot(sun);
      const gloss = Math.max(0, half.dot(normal)) ** (f.type === 2 ? 34 : 19);
      const shine = f.type === 2 ? 188 : f.type === 1 ? 84 : 12;
      const trans = f.type === 1 ? .19 + Math.abs(diffuse) * .17 : 0;
      const dist = clamp((f.a.y / width) * (shrub ? 1.75 : 1));
      const ambient = .246 + .211 * dist + .04 * normal.y;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const s = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / area;
          const t = ((y - a.y) * (b.x - a.x) - (x - a.x) * (b.y - a.y)) / area;
          const w = 1 - s - t;
          if (s < 0 || t < 0 || w < 0) continue;
          const z = a.z * w + b.z * s + c.z * t;
          const i = y * n + x;
          if (depth[i] >= z) continue;
          depth[i] = z;
          if (key) continue;
          const u = Math.round(f.u.x * w + f.v.x * s + f.w.x * t);
          const v = Math.round(f.u.y * w + f.v.y * s + f.w.y * t);
          const h = f.u.z * w + f.v.z * s + f.w.z * t + bias;
          const k = v * n + u;
          let lit = 0;
          for (let j = -1; j <= 1; j++) {
            for (let l = -1; l <= 1; l++) lit += Number(h >= shadows[k + j * n + l]);
          }
          lit /= 9;
          const bounce = .11 * clamp(1 - (shadows[k] - h) * 3 / width);
          const direct = (trans + Math.max(0, diffuse) * .69) * lit;
          const specular = lit * gloss * shine;
          const fill = ambient + bounce;
          buffer[i * 4] = Math.min(255, f.color[0] * (.92 * fill + direct) + specular);
          buffer[i * 4 + 1] = Math.min(255, f.color[1] * (fill + .96 * direct) + specular);
          buffer[i * 4 + 2] = Math.min(255, f.color[2] * (1.14 * fill + .75 * direct) + specular * .92);
          buffer[i * 4 + 3] = 255;
        }
      }
    }
    if (key) shadows = depth.slice();
  }
  return buffer;
}

for (const [file, cols, rows, size] of [
  ["hearth_canopy", 3, 2, 384],
  ["hearth_berries", 3, 2, 224],
  ["hearth_flora", 4, 3, 160],
]) {
  const shrub = file !== "hearth_canopy", plant = file === "hearth_flora";
  const n = size * 3;
  const images = [];
  for (let i = 0; i < cols * rows; i++) {
    const faces = model(i, shrub, plant);
    const pixels = render(faces, plant ? 1 : shrub ? 1.17 : 3.84, shrub, n);
    const input = await sharp(pixels, { raw: { width: n, height: n, channels: 4 } })
      .resize(size, size).png().toBuffer();
    images.push({ input, left: i % cols * size, top: Math.floor(i / cols) * size });
  }
  await sharp({ create: { width: cols * size, height: rows * size, channels: 4, background: "#00000000" } })
    .composite(images).webp({quality: 92, effort: 5})
    .toFile(join(process.argv[2] ?? "public/assets/age1/env", file + ".webp"));
}
