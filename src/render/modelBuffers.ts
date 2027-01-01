import { BufferAttribute, Float16BufferAttribute, Float32BufferAttribute } from "three";

/** Catalogue vertices are authored in local tile coordinates, never in
 * map space. Half precision keeps a fraction of a pixel at the nearest
 * gameplay zoom. Three's normal float path still serves older WebKit. */
export function localPositions(xyz:number[]):BufferAttribute {
  return typeof Reflect.get(globalThis,"Float16Array")==="function"
    ? new Float16BufferAttribute(xyz,3) : new Float32BufferAttribute(xyz,3);
}

export function triangleIndices(faces:number[],vertices:number):BufferAttribute {
  // 255 is the primitive restart marker in WebGL2. Larger palettes need
  // unsigned shorts. Leave the exceptional large-mesh path available.
  const data=vertices<=255?new Uint8Array(faces):
    vertices<=65535?new Uint16Array(faces):new Uint32Array(faces);
  return new BufferAttribute(data,1);
}
