/**
 * Deterministic blade, fern and reed cutouts. Paint a small six-view atlas
 * once per environment, including self-shadow, blade ridges and seed heads.
 * The lit cards receive the same sunlight and shadows as the terrain.
 */
import * as THREE from "three";
import { environmentFog } from "./environmentFog";
import { hash2 } from "./noise";
import type { FoliageKit } from "./foliage";

export type GroundPlant = "grassClumps" | "ferns" | "reeds";
const SIZE = 160;

function paint(ctx: CanvasRenderingContext2D, id: number): void {
  let index = 0;
  const rand = (low: number, high: number) => low + hash2(index++, id, 1733) * (high - low);
  const blade = (x: number, y: number, tipX: number, tipY: number, w: number, bend: number, tip: string, base: string) => {
    const color = ctx.createLinearGradient(x, y, tipX, tipY);
    color.addColorStop(0, base);
    color.addColorStop(.71, tip);
    color.addColorStop(1, "#d5c87d");
    ctx.fillStyle = color;
    const knee = Math.min(tipY, y) - bend;
    const kneeX = x * .49 + tipX * .51;
    ctx.beginPath();
    ctx.moveTo(x - w * .37, y);
    ctx.quadraticCurveTo(kneeX - w, knee, tipX, tipY);
    ctx.quadraticCurveTo(kneeX + w, knee + w * .66, x + w * .47, y);
    ctx.fill();
  };

  if (id === 2 || id === 3) {
    for (let j = 0; j < 11; j++) {
      const reach = rand(29, 66) * (j % 2 ? 1 : -1);
      const h = rand(41, 96) * (j >= 7 ? .72 : 1);
      const droop = rand(.44, .77);
      const x0 = 78 + rand(-7, 7);
      const tone = ["#577220","#7a922c","#9dae47","#9b9e3f"][j % 4]!;
      const point = (t: number) => ({
        x: x0 + reach * t,
        y: 145 - h * (2 * t - t * t * (1 + droop * .62)),
      });
      const tip = point(1);
      blade(x0, 144, tip.x, tip.y, 3.5, h * droop * .6, tone, "#151b07");
      for (let k = 1; k < 10; k++) {
        const t = k / 10;
        const a = point(t);
        const b = point(t + .134);
        const len = 17 * Math.sin(t * Math.PI);
        for (const sign of [-1, 1]) {
          blade(a.x, a.y, b.x + Math.sign(reach) * len * .29, b.y + len * sign, 4.1, 1.8, tone, "#263416");
        }
      }
    }
    return;
  }
  const reeds = id >= 4;
  const clusters = reeds ? 3 : 6;
  for (let i = 0; i < clusters; i++) {
    const root = rand(43, 117), ground = rand(113, 149);
    for (let j = 0; j < 18; j++) {
      const x = root + rand(-16, 16);
      const dx = (x - root) * 1.32 + rand(-14, 14);
      const y = ground - rand(34, reeds ? 88 : 81) + Math.abs(dx) * .46;
      const tone = ["#4c6126", "#718632", "#80902e", "#8d9e3c", "#b2ad54", "#d0b353"][Math.floor(rand(0, 6))]!;
      blade(x, ground, x + dx, y, rand(2.4, 5.2), rand(0, 11), tone, "#201d0b");
    }
    if (!reeds && id === 0) continue;
    for (let n = 0; n < (reeds ? 3 : 1); n++) {
      const tipX = root + rand(-18, 18);
      const tipY = (reeds ? 20 : 37) + rand(0, 38);
      blade(root, ground, tipX, tipY, 2.45, 0, "#c8ac62", "#252512");
      ctx.fillStyle = reeds ? "#6d4322" : "#f4dfa3";
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, reeds ? 3.7 : 4.3, reeds ? 11 : 4, (tipX - root) * .01, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = reeds ? "#c28642" : "#efb946";
      ctx.fillRect(tipX - 1, tipY - 2, 2, reeds ? 9 : 4);
    }
  }
}

export function paintUndergrowth(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * 3;
  canvas.height = SIZE * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate((i % 3) * SIZE, Math.floor(i / 3) * SIZE);
    ctx.beginPath();
    ctx.rect(3, 3, SIZE - 6, SIZE - 6);
    ctx.clip();
    paint(ctx, i);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}

export function plantKit(kind: GroundPlant): FoliageKit {
  const width = kind === "reeds" ? .92 : kind === "ferns" ? 1.29 : .91;
  const height = kind === "reeds" ? 1.32 : kind === "ferns" ? 1.14 : .70;
  const card = new THREE.PlaneGeometry(width, height);
  card.translate(0, height * .38, 0);
  const normals = card.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return {close: card, combat: card.clone(), strategic: card.clone()};
}

export function plantMaterial(kind: GroundPlant, atlas: THREE.Texture): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({map: atlas, alphaTest: .30});
  const right = {value: new THREE.Vector3(1, 0, 0)};
  const time = {value: 0};
  mat.userData.right = right;
  mat.userData.uTime = time;
  const cell = kind === "grassClumps" ? 0 : kind === "ferns" ? 2 : 4;
  mat.customProgramCacheKey = () => "hearth-understory-" + kind;
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = environmentFog(shader.fragmentShader);
    shader.uniforms.uRight = right;
    shader.uniforms.uTime = time;
    shader.vertexShader = "uniform vec3 uRight; uniform float uTime;\n" + shader.vertexShader
      .replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float variant = fract(dot(root.xz,vec2(.34,.576)));
        float index = ${cell}.0 + step(${cell === 0 ? ".79" : ".5"},variant);
        vec2 tile = vec2(mod(index,3.), 1.-floor(index/3.));
        vMapUv.x = mix(vMapUv.x, 1.-vMapUv.x, step(.5, fract(variant*5.)));
        vMapUv = (tile + vMapUv) / vec2(3.,2.);
      `)
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float wind = sin(root.x * 1.7 + root.z*.4 + uTime * 2.15) * .062 * max(0.,position.y);
        vec3 axis = normalize(uRight * mat3(instanceMatrix));
        transformed = vec3(0., position.y, 0.) + axis * (position.x + wind);
      `);
  };
  return mat;
}
