import * as THREE from "three";

export enum Panel { Ordinary, Hide, Tool, Face }

const { sin, cos } = Math;
// A 256×152 scrap between the original triangles and the crest strip. Paint
// the nap and pleats once. They stay on the body as it turns or lunges.
let hide: ImageData | undefined;
export function drawHide(ctx: CanvasRenderingContext2D, apron: boolean): void {
  if (!hide) {
    hide = ctx.createImageData(256, 152);
    for (let y = 0; y < hide.height; y++) {
      for (let x = 0; x < hide.width; x++) {
        const k = 4*(y*hide.width+x);
        const fold = x*.37 + 1.12*sin(y*.13+x*.053);
        const pleat = sin(fold) * (.5+.5*cos(.094*y+.14*x));
        const nap = 13*sin(fold*4+y*.39) + 14*cos(x*2.5+.84*y);
        const edge = Math.abs(y-55);
        const belt = edge<4 ? edge<2 ? -61 : 34 : 0;
        const value = 208 + 47*pleat + nap + belt + 16*cos(y*.79+fold);
        hide.data[k] = value + 8;
        hide.data[k+1] = value;
        hide.data[k+2] = value - 5;
        hide.data[k+3] = 255;
      }
    }
  }
  ctx.putImageData(hide, 0, 784);
  if (apron) {
    // Next scrap over, reuse the same nap on the gatherer's wrap. Two
    // rows of pale stitches frame a band of ochre chevrons. At distance
    // the mips turn these into a warm broken line against the clan dye.
    const wrap = ctx.createImageData(256,152);
    for (let y=0; y<152; ++y) {
      for (let x=0; x<256; ++x) {
        const k = 4*(256*y+x);
        const nap = hide.data[k+1]!;
        const peak = 110+Math.abs((x%32)-16);
        const stitched = (Math.abs(y-21)<3 || Math.abs(y-131)<3) && x%12<8;
        const chevron = Math.abs(y-peak)<3.5;
        const shade = stitched || chevron ? 249 : y<27 || y>103 ? nap*.25 : nap*.53;
        wrap.data[k] = shade*1.17;
        wrap.data[k+1] = shade*.78;
        wrap.data[k+2] = shade*.52;
        wrap.data[k+3] = 255;
      }
    }
    ctx.putImageData(wrap, 272, 784);
  }
}

/** At the normal camera distance a triangle in a hide coat can cover less
 * than a pixel. Sample its own patch of the atlas, not the unrelated triangle
 * across the UV seam. Merge only vertices that have identical animation
 * samples and agree on the material. Keep the pin's live civilization UVs. */
export function distancePaint(geo: THREE.BufferGeometry, source: THREE.BufferGeometry,
  pixels: Uint8ClampedArray, size: number, panels?: Panel[]) {
  const elements = new Uint32Array(source.index!.array);
  const lookup = geo.getAttribute("vertexIndex");
  const point = geo.getAttribute("position");
  const uv = geo.getAttribute("uv"), original = source.getAttribute("uv");
  const paint = geo.getAttribute("color"), mask = geo.getAttribute("teamMask");
  const linear = new THREE.Color();
  const representative = new Int32Array(paint.count * 2).fill(-1);
  const index = new Int32Array(paint.count).fill(-1);
  const weight = new Uint16Array(paint.count);
  const locked = new Uint8Array(paint.count);
  const portrait = new Uint8Array(paint.count);
  const attributes = new Float32Array(paint.count * 6);
  const toolCorners = new Int32Array(8).fill(-1);
  const reach = new Float32Array(8).fill(-Infinity);

  for (let face = 0; face < elements.length; face += 3) {
    const a = elements[face]!, b = elements[face+1]!, c = elements[face+2]!;
    const u = (original.getX(a) + original.getX(b) + original.getX(c)) / 3;
    const v = (original.getY(a) + original.getY(b) + original.getY(c)) / 3;
    for (let k = face; k < face + 3; ++k) {
      const i = elements[k]!;
      if (index[i]! >= 0) {
        elements[k] = index[i]!;
        continue;
      }
      const material = mask.getX(i);
      if (material > 1.5) {
        locked[i] = portrait[i] = 1;
        paint.setXYZ(i, 1, 1, 1);
        index[i] = i;
        continue;
      }
      // Heads, weapons, baskets and the ram keep their actual painted
      // textures. Protect grips, faces and points from the normal-camera
      // reduction. The extreme crowd tiers use their joint-bound outlines.
      if (panels?.[i] !== Panel.Hide) {
        if (panels?.[i] === Panel.Tool || panels?.[i] === Panel.Face) portrait[i] = 1;
        if (panels?.[i] === Panel.Tool) {
          // A small hand axe can otherwise collapse into a single dot
          // at strategic zoom. Keep its grip and edge in every pose.
          for (let d=0; d<8; ++d) {
            const score = (d&1 ? 1 : -1)*point.getX(i) + (d&2 ? 1 : -1)*point.getY(i)
              + (d&4 ? 1 : -1)*point.getZ(i);
            if (score > reach[d]!) {
              reach[d] = score;
              toolCorners[d] = i;
            }
          }
        }
        index[i] = i;
        continue;
      }
      const x = Math.floor(size * (.49*u + .51*original.getX(i)));
      const y = Math.floor(size * (.49*v + .51*original.getY(i)));
      const offset = 4 * (y*size+x);
      linear.setRGB(pixels[offset]!/255, pixels[offset+1]!/255, pixels[offset+2]!/255, THREE.SRGBColorSpace);
      const r = linear.r * paint.getX(i), g = linear.g * paint.getY(i), blue = linear.b * paint.getZ(i);
      const dyed = material > .52 || blue > Math.max(r,g) + .051;
      const key = 2*lookup.getX(i) + (dyed ? 1 : 0);
      let j = representative[key]!;
      if (j < 0) {
        representative[key] = j = i;
        const fold = .5 + point.getX(j)*.79 + point.getZ(j)*.25;
        uv.setXY(j, (6+244*fold)/size, (790+79*(1.72-point.getY(j)))/size);
        if (dyed) mask.setX(j, 1);
        paint.setXYZ(j, r, g, blue);
      } else {
        paint.setXYZ(j, r+paint.getX(j), g+paint.getY(j), blue+paint.getZ(j));
      }
      index[i] = elements[k] = j;
      weight[j] = weight[j]! + 1;
    }
  }
  for (const i of toolCorners) if (i >= 0) locked[i] = 1;
  for (let i = 0; i < paint.count; i++) {
    const n = weight[i]!;
    if (n) {
      const scale = 1.42/n;
      paint.setXYZ(i, paint.getX(i)*scale, paint.getY(i)*scale, paint.getZ(i)*scale);
    }
    attributes[6*i] = paint.getX(i);
    attributes[6*i+1] = paint.getY(i);
    attributes[6*i+2] = paint.getZ(i);
    attributes[6*i+3] = mask.getX(i);
    attributes[6*i+4] = uv.getX(i);
    attributes[6*i+5] = uv.getY(i);
  }
  return {elements, locked, portrait, attributes};
}
