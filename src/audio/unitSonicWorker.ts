/** Pure sound art worker. The only output is a short original mono PCM
 * waveform; no game state, visibility or gameplay event processing. */
import {renderSonicClip,type SonicRecipe} from "./unitSonicSynth";
const scope=self as unknown as {onmessage:((message:MessageEvent<{key:string;recipe:SonicRecipe}>)=>void)|null;postMessage:(data:unknown,transfer:Transferable[])=>void};
scope.onmessage=e=>{
 const {key,recipe}=e.data;
 try{const samples=renderSonicClip(recipe);scope.postMessage({key,samples},[samples.buffer]);}
 catch{scope.postMessage({key},[]);}
};
