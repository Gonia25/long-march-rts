import { SCALE } from "../sim/math/fixed";
import { fxToTiles, type DecodedSnapshot } from "./snapshot";
import type { RenderSnapshot, SnapshotEntity } from "./types";

const FOG_VISIBLE = 2;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function interpolateSnapshots(prev: RenderSnapshot | undefined, curr: RenderSnapshot, alpha: number): RenderSnapshot {
  if (prev === undefined || alpha >= 1) return curr;
  const prevBySlot = new Map<number, SnapshotEntity>();
  for (const entity of prev.entities) prevBySlot.set(entity.slot, entity);
  const entities = curr.entities.map((entity) => {
    const before = prevBySlot.get(entity.slot);
    if (before === undefined || before.typeIndex !== entity.typeIndex || before.owner !== entity.owner) return entity;
    // The impact pose is shown on the cooldown reset. Turn with it, even
    // when the next target was behind the attacker on the previous tick.
    const impact = (entity.cooldownTicks ?? 0) > (before.cooldownTicks ?? 0);
    const turn = (entity.facing - before.facing) / SCALE;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    return {
      ...entity,
      posX: Math.round(lerp(before.posX, entity.posX, alpha)),
      posY: Math.round(lerp(before.posY, entity.posY, alpha)),
      facing: impact ? entity.facing : Math.round(before.facing + shortest * SCALE * alpha),
    };
  });
  return { ...curr, entities, displayTick: lerp(prev.tick, curr.tick, alpha) };
}

function fogAt(fog: Uint8Array | undefined, width: number, tileX: number, tileY: number): number {
  if (fog === undefined) return FOG_VISIBLE;
  if (tileX < 0 || tileY < 0 || tileX >= width) return 0;
  return fog[tileY * width + tileX] ?? 0;
}

export function applyFogToSnapshot(
  snapshot: DecodedSnapshot,
  fog: Uint8Array | undefined,
  mapWidth: number,
  localPlayer: number,
  previousVisible?: RenderSnapshot,
): RenderSnapshot {
  if (fog === undefined && !snapshot.concealedSlots) return snapshot;
  // A slot that was visible can die or simply leave sight. Subtract every
  // living slot before filtering. Only deaths of previously visible units
  // cross this boundary, never hidden positions or a list of hidden units.
  const confirmedDeaths = new Set(previousVisible?.entities.map(entity => entity.slot));
  for (const entity of snapshot.entities) confirmedDeaths.delete(entity.slot);
  if (snapshot.concealedSlots) for (const slot of snapshot.concealedSlots) confirmedDeaths.delete(slot);
  const destroyedBuildings=new Set(previousVisible?.buildings.map(b=>b.slot));
  for(const b of snapshot.buildings) destroyedBuildings.delete(b.slot);
  for (const b of previousVisible?.buildings??[]) {
    if (b.owner!==localPlayer && fogAt(fog,mapWidth,b.tileX,b.tileY)!==FOG_VISIBLE) destroyedBuildings.delete(b.slot);
  }
  const visible: DecodedSnapshot = {
    ...snapshot,
    confirmedDeaths, destroyedBuildings,
    entities: snapshot.entities.filter((entity) => {
      if (entity.owner === localPlayer) return true;
      const tx = Math.floor(fxToTiles(entity.posX));
      const ty = Math.floor(fxToTiles(entity.posY));
      return fogAt(fog, mapWidth, tx, ty) === FOG_VISIBLE;
    }),
    buildings: snapshot.buildings.filter((building) => {
      if (building.owner === localPlayer) return true;
      return fogAt(fog, mapWidth, building.tileX, building.tileY) === FOG_VISIBLE;
    }),
    resources: snapshot.resources.filter((site) => fogAt(fog, mapWidth, site.tileX, site.tileY) === FOG_VISIBLE),
  };
  if (visible.concealedSlots) delete visible.concealedSlots;
  if(snapshot.slingReleases?.length){
    const units=new Set(visible.entities.map(e=>e.slot));
    const buildings=new Set(visible.buildings.map(b=>b.slot));
    visible.slingReleases=snapshot.slingReleases.filter(r=>units.has(r.from) &&
      (r.building?buildings:units).has(r.target));
  }
  return visible;
}
