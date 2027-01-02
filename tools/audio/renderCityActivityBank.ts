/** Original non-musical city ambience; regenerate from authored pure PCM. */
import {writeFileSync,mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {CITY_COLORS,CITY_RATE,renderCityColor} from "../../src/audio/cityActivitySynth";
const sr=CITY_RATE,gap=Math.round(.07*sr),headroom=.70;let frames=0;
const index:Record<string,[number,number]>={},clips:Float32Array[]=[];
for(const color of CITY_COLORS){const a=renderCityColor(color);index[color]=[frames/sr,a.length/sr];clips.push(a,new Float32Array(gap));frames+=a.length+gap;}
const file=Buffer.alloc(44+frames*2);file.write("RIFF",0);file.writeUInt32LE(file.length-8,4);file.write("WAVEfmt ",8);file.writeUInt32LE(16,16);file.writeUInt16LE(1,20);file.writeUInt16LE(1,22);file.writeUInt32LE(sr,24);file.writeUInt32LE(sr*2,28);file.writeUInt16LE(2,32);file.writeUInt16LE(16,34);file.write("data",36);file.writeUInt32LE(frames*2,40);
let k=44;for(const a of clips)for(const v of a){file.writeInt16LE(Math.round(v*headroom*32767),k);k+=2;}
const scratch=mkdtempSync(join(tmpdir(),"city-activity-"));
try {
 const wav=join(scratch,"bank.wav");writeFileSync(wav,file);
 const output="public/assets/age1/audio/hearth/city-activity-v1.mp3";
 execFileSync("ffmpeg",["-y","-hide_banner","-loglevel","error","-i",wav,"-c:a","libmp3lame","-b:a","64k","-ar",String(sr),output]);
 const duration=Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",output],{encoding:"utf8"}).trim());
 writeFileSync("src/audio/cityActivityIndex.ts","// Generated original non-musical city ambience.\nexport const CITY_HEADROOM="+headroom+";\nexport const CITY_BANK_SECONDS="+frames/sr+";\nexport const CITY_PADDED_SECONDS="+duration+";\nexport const CITY_SLICES:Readonly<Record<string,readonly [number,number]>>="+JSON.stringify(index)+";\n");
 console.log({clips:Object.keys(index).length,seconds:frames/sr,decodedBytes:frames*4,compressedBytes:statSync(output).size});
}finally{rmSync(scratch,{recursive:true,force:true});}
