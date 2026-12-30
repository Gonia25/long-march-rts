/**
 * glTF bulk transforms: scale, vertex-color stylization, team mask, LOD meshes, compression.
 */

import { NodeIO } from "@gltf-transform/core";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import {
  cloneDocument,
  dedup,
  flatten,
  join,
  meshopt,
  prune,
  quantize,
  reorder,
  simplify,
  weld,
} from "@gltf-transform/functions";
import { stylizeColor } from "./palette.mjs";

const io = new NodeIO();

export async function readGlb(path) {
  return io.read(path);
}

export async function writeGlb(doc, path) {
  await io.write(path, doc);
}

function meshBounds(mesh) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    if (!pos) continue;
    const arr = pos.getArray();
    for (let i = 1; i < arr.length; i += 3) {
      minY = Math.min(minY, arr[i]);
      maxY = Math.max(maxY, arr[i]);
    }
  }
  return { minY, maxY, height: maxY - minY };
}

function applyScaleToDocument(doc, scale) {
  if (Math.abs(scale - 1) < 1e-6) return;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const arr = pos.getArray();
      for (let i = 0; i < arr.length; i++) {
        arr[i] *= scale;
      }
      pos.setArray(arr);
    }
  }
}

function footToGround(doc) {
  let minY = Infinity;
  for (const mesh of doc.getRoot().listMeshes()) {
    const b = meshBounds(mesh);
    minY = Math.min(minY, b.minY);
  }
  if (!Number.isFinite(minY) || minY === 0) return;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const arr = pos.getArray();
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= minY;
      }
      pos.setArray(arr);
    }
  }
}

function sampleTextureColor(tex, u, v) {
  if (!tex) return null;
  const image = tex.getImage();
  const size = tex.getSize();
  if (!image || !size) return null;
  const [w, h] = size;
  const x = Math.max(0, Math.min(w - 1, Math.floor(u * w)));
  const y = Math.max(0, Math.min(h - 1, Math.floor((1 - v) * h)));
  const idx = (y * w + x) * 4;
  if (idx + 2 >= image.length) return null;
  return [image[idx] / 255, image[idx + 1] / 255, image[idx + 2] / 255];
}

function stylizePrimitive(doc, prim, style, forceClass) {
  const pos = prim.getAttribute("POSITION");
  if (!pos) return { positions: new Float32Array(0), colors: new Float32Array(0) };
  const count = pos.getCount();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const teamMask = new Float32Array(count);
  const uv = prim.getAttribute("TEXCOORD_0");
  const colAttr = prim.getAttribute("COLOR_0");
  const baseColorTex = prim.getMaterial()?.getBaseColorTexture();

  const posArr = pos.getArray();
  const uvArr = uv?.getArray();
  const colArr = colAttr?.getArray();
  for (let i = 0; i < count; i++) {
    positions[i * 3] = posArr[i * 3];
    positions[i * 3 + 1] = posArr[i * 3 + 1];
    positions[i * 3 + 2] = posArr[i * 3 + 2];
    let r = 0.7;
    let g = 0.65;
    let b = 0.55;
    if (colArr) {
      r = colArr[i * 3] ?? colArr[i * 4] ?? r;
      g = colArr[i * 3 + 1] ?? colArr[i * 4 + 1] ?? g;
      b = colArr[i * 3 + 2] ?? colArr[i * 4 + 2] ?? b;
    } else if (uvArr && baseColorTex) {
      const sampled = sampleTextureColor(baseColorTex, uvArr[i * 2], uvArr[i * 2 + 1]);
      if (sampled) [r, g, b] = sampled;
    }
    const styled = stylizeColor(r, g, b, style, forceClass);
    colors[i * 3] = styled.rgb[0];
    colors[i * 3 + 1] = styled.rgb[1];
    colors[i * 3 + 2] = styled.rgb[2];
    teamMask[i] = styled.teamMask;
  }

  prim.setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(colors));
  prim.setAttribute("_TEAMMASK", doc.createAccessor().setType("SCALAR").setArray(teamMask));
  prim.setAttribute("TEXCOORD_0", null);
  if (prim.getMaterial()) {
    const mat = prim.getMaterial();
    mat.setBaseColorFactor([1, 1, 1, 1]);
    mat.setMetallicFactor(0);
    mat.setRoughnessFactor(0.85);
    mat.setBaseColorTexture(null);
    mat.setMetallicRoughnessTexture(null);
    mat.setNormalTexture(null);
    mat.setOcclusionTexture(null);
    mat.setEmissiveTexture(null);
  }
  return { positions, colors };
}

async function optimizeDocument(doc, style) {
  await MeshoptEncoder.ready;
  await doc.transform(
    dedup(),
    weld({ tolerance: 0.0005 }),
    meshopt({ encoder: MeshoptEncoder }),
    quantize({
      quantizePosition: style.lod.quantizePosition,
      quantizeNormal: style.lod.quantizeNormal,
    }),
    prune(),
  );
}

export async function processSourceGlb(inputPath, style, category) {
  const baseDoc = await readGlb(inputPath);
  await baseDoc.transform(flatten(), join());

  const targetHeight = style.scaleByCategory[category] ?? style.scaleByCategory.prop ?? 1;
  let combinedHeight = 0;
  for (const mesh of baseDoc.getRoot().listMeshes()) {
    combinedHeight = Math.max(combinedHeight, meshBounds(mesh).height);
  }
  if (combinedHeight > 1e-6) {
    applyScaleToDocument(baseDoc, targetHeight / combinedHeight);
  }
  footToGround(baseDoc);

  const forceClass =
    category === "unit" ? "fur" : category === "bush" || category === "tree" ? "foliage" : category === "fence" ? "wood" : undefined;

  let allPos = [];
  let allCol = [];
  for (const mesh of baseDoc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const { positions, colors } = stylizePrimitive(baseDoc, prim, style, forceClass);
      allPos.push(positions);
      allCol.push(colors);
    }
  }

  const closeDoc = cloneDocument(baseDoc);
  await optimizeDocument(closeDoc, style);

  const combatDoc = cloneDocument(baseDoc);
  await MeshoptSimplifier.ready;
  await combatDoc.transform(
    simplify({ simplifier: MeshoptSimplifier, ratio: style.lod.combatRatio, error: 0.02 }),
  );
  await optimizeDocument(combatDoc, style);

  const strategicDoc = cloneDocument(baseDoc);
  await strategicDoc.transform(
    simplify({ simplifier: MeshoptSimplifier, ratio: style.lod.strategicRatio, error: 0.05 }),
  );
  await optimizeDocument(strategicDoc, style);

  const mergedPos = concatFloat32(allPos);
  const mergedCol = concatFloat32(allCol);

  return {
    closeDoc,
    combatDoc,
    strategicDoc,
    preview: { positions: mergedPos, colors: mergedCol },
    triangleCounts: {
      close: countTriangles(closeDoc),
      combat: countTriangles(combatDoc),
      strategic: countTriangles(strategicDoc),
    },
  };
}

function concatFloat32(chunks) {
  const len = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Float32Array(len);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      if (idx) tris += idx.getCount() / 3;
      else {
        const pos = prim.getAttribute("POSITION");
        if (pos) tris += pos.getCount() / 3;
      }
    }
  }
  return Math.floor(tris);
}

export function stampMetadata(doc, meta) {
  doc.getRoot().setExtras({
    ...(doc.getRoot().getExtras() ?? {}),
    longMarchPipeline: meta,
  });
}