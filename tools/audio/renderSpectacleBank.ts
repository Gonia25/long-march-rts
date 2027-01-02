/** Rebuild original abstract cinematic effects; no third-party audio. */
import {writeFileSync,mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {SPECTACLE_SECONDS,SPECTACLE_RATE,renderSpectacle,type SpectacleArt} from "../../src/audio/spectacleSonicSynth";
const sr=SPECTACLE_RATE,gap=Math.round(.07*sr),headroom=.70;
const index:Record<string,[number,number]>={},clips:Float32Array[]=[];
let frames=0;
for(const key of Object.keys(SPECTACLE_SECONDS) as SpectacleArt[])for(let variant=0;variant<3;variant++){
 const a=renderSpectacle(key,variant);index[key+"|"+variant]=[frames/sr,a.length/sr];clips.push(a,new Float32Array(gap));frames+=a.length+gap;
}
const file=Buffer.alloc(44+frames*2);file.write("RIFF",0);file.writeUInt32LE(file.length-8,4);file.write("WAVEfmt ",8);file.writeUInt32LE(16,16);file.writeUInt16LE(1,20);file.writeUInt16LE(1,22);file.writeUInt32LE(sr,24);file.writeUInt32LE(sr*2,28);file.writeUInt16LE(2,32);file.writeUInt16LE(16,34);file.write("data",36);file.writeUInt32LE(frames*2,40);
let k=44;for(const a of clips)for(const v of a){file.writeInt16LE(Math.round(v*headroom*32767),k);k+=2;}
const scratch=mkdtempSync(join(tmpdir(),"spectacle-bank-"));
try {
 const wav=join(scratch,"bank.wav");writeFileSync(wav,file);
 const output="public/assets/age1/audio/hearth/spectacle-sonic-v1.mp3";
 execFileSync("ffmpeg",["-y","-hide_banner","-loglevel","error","-i",wav,"-c:a","libmp3lame","-b:a","64k","-ar",String(sr),output]);
 const duration=Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",output],{encoding:"utf8"}).trim());
 writeFileSync("src/audio/spectacleSonicIndex.ts","// Generated original fictional spectacle audio.\nexport const SPECTACLE_HEADROOM="+headroom+";\nexport const SPECTACLE_BANK_SECONDS="+frames/sr+";\nexport const SPECTACLE_PADDED_SECONDS="+duration+";\nexport const SPECTACLE_SLICES:Readonly<Record<string,readonly [number,number]>>="+JSON.stringify(index)+";\n");
 console.log({clips:Object.keys(index).length,seconds:frames/sr,decodedBytes:frames*4,compressedBytes:statSync(output).size});
}finally{rmSync(scratch,{recursive:true,force:true});}
