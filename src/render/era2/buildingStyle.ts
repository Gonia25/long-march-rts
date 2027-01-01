import { capitalVisualKey } from "./capitals";
import { retainedStyle } from "./retained";
import { evolutionVisualKey } from "../era5_6/evolutionVisual";

interface BuildingStyle {
  readonly key:string;
  readonly capital:string|undefined;
  readonly evolutionKey:string|undefined;
  readonly retained:number|undefined;
}

// Mirrors the native catalogue, not the number of structures on the map.
// Compute once per observed age so masked meters and the actual models
// always agree, including for a retained clinic or mechanized farm.
const cache=new Map<string,BuildingStyle[]>();
export function buildingStyle(id:string,ownerAge?:number):BuildingStyle {
  let styles=cache.get(id);
  if(!styles)cache.set(id,styles=[]);
  const age=ownerAge && Number.isInteger(ownerAge) && ownerAge>=1 && ownerAge<=18 ? ownerAge : 0;
  const cached=styles[age];
  if(cached)return cached;
  const capital=capitalVisualKey(id,age);
  const evolutionKey=evolutionVisualKey(id,age);
  const retained=capital || evolutionKey ? undefined : retainedStyle(id,age);
  const key=capital ?? evolutionKey ?? (retained ? id+"::retained"+retained : id);
  return styles[age]={key,capital,evolutionKey,retained};
}
