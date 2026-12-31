/**
 * Run with node tools/hearth-grain.mjs. Project the permanent Hearth sun
 * onto the CC0 ground scans once. Each channel is an independent scalar
 * material, packed about half grey so the mip chain converges to neutral.
 * The time-varying cloud and cast shadows remain in the renderer.
 */
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const dir = fileURLToPath(new URL("../public/assets/age1/env/", import.meta.url));
const size = 512;
const [grass, stems, forest, silt, dust, stone, leaves, rock] = await Promise.all([
  "grass_diff", "lush_diff", "forest_diff", "mud_diff", "path_diff", "rock_diff", "grass_nor", "rock_nor"
].map(name => sharp(join(dir, name + ".jpg")).resize(size,size).removeAlpha().raw().toBuffer()));

const rgb = Buffer.alloc(size * size * 3);
const linear = Array.from({length:256}, (_, i) => i <= 10 ? i/3294.6 : ((i/255+.055)/1.055)**2.4);
const encode = v => Math.round(Math.max(0,Math.min(1,.502+v))*255);
// The source normal's Y points along texture V. Three.js uploads these
// photographs with flipY, with increasing world Z following increasing V.
function slope(map,i) {
  const x = map[i]/255-.5, z = map[i+1]/255-.5;
  return (-.74*x+.38*z)/Math.sqrt(1.+x*x+z*z);
}
for (let i=0; i<rgb.length; i+=3) {
  const meadow = linear[grass[i+1]]-.108;
  const blade = linear[stems[i+1]]-.159;
  const pebble = linear[stone[i]]-.171;
  const soil = linear[forest[i]]-.149;
  const damp = linear[silt[i+1]]-.072;
  const grit = linear[dust[i]]-.330;
  rgb[i] = encode(4.03*meadow+1.36*blade+.48*slope(leaves,i));
  rgb[i+1] = encode(1.72*pebble+.36*slope(rock,i));
  rgb[i+2] = encode(2.43*soil+1.72*damp+.95*grit);
}
// Chroma subsampling would leak detail from a grassy ridge into the
// adjacent shale. Keep independent full-resolution channels.
await sharp(rgb,{raw:{width:size,height:size,channels:3}})
  .jpeg({quality:81,chromaSubsampling:"4:4:4",mozjpeg:true})
  .toFile(join(dir,"hearthland.jpg"));
