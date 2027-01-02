import {exportScenarioJson,type ScenarioFile} from '../sim/serialization/scenario';
const KEY='long-march-local-scenario-designs-v1';
const LIMIT=10;
export interface LocalScenarioDesign {name:string;json:string;}
export function loadLocalDesigns(storage:Storage|undefined):LocalScenarioDesign[]{
 if(!storage)throw new Error('Local design storage is unavailable.');
 const value=storage.getItem(KEY);if(!value)return [];
 const list:unknown=JSON.parse(value);if(!Array.isArray(list))throw new Error('Saved designs could not be read.');
 return list.filter((entry):entry is LocalScenarioDesign=>!!entry&&typeof entry.name==='string'&&typeof entry.json==='string').slice(0,LIMIT);
}
export function saveLocalDesign(storage:Storage|undefined,scenario:ScenarioFile):void{
 if(!storage)throw new Error('Local design storage is unavailable.');
 const name=scenario.name.trim()||'Untitled';const old=loadLocalDesigns(storage),other=old.filter(item=>item.name!==name);
 if(other.length>=LIMIT)throw new Error('Ten designs are already saved. Reuse an existing design name, or delete a saved design. Exporting is a backup and does not free a slot.');
 storage.setItem(KEY,JSON.stringify([{name,json:exportScenarioJson(scenario)},...other]));
}

/** Remove exactly one explicitly selected local design; never the open draft. */
export function deleteLocalDesign(storage:Storage|undefined,name:string):boolean{
 if(!storage)throw new Error('Local design storage is unavailable.');
 if(!name)return false;
 const old=loadLocalDesigns(storage);const next=old.filter(item=>item.name!==name);
 if(next.length===old.length)return false;
 storage.setItem(KEY,JSON.stringify(next));return true;
}
const RETURN_KEY='long-march-editor-return-v1';
/** Preserve the original editor draft, never the progressed live match. */
export function queueScenarioEditorReturn(storage:Storage,json:string):void {storage.setItem(RETURN_KEY,json);}
export function consumeScenarioEditorReturn(storage:Storage):string|undefined {const json=storage.getItem(RETURN_KEY);if(json===null)return undefined;storage.removeItem(RETURN_KEY);return json;}
