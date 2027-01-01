/**
 * Capture the two settlers and the other five Primal units directly from
 * the authored idle pose. Uses the same animation textures, clothing,
 * normal maps and lighting code as the battlefield. Run after rebuilding
 * the figures with node tools/hearth-portraits.mjs, with Playwright's
 * Chromium installed or CHROMIUM_PATH pointing to a local executable.
 */
import { createServer } from "vite";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

// ID, variant, portrait name, angle, angle above horizontal, crop width,
// crop centre, horizontal offset, lighting azimuth relative to camera.
const cuts=[
  ["civilian",12,"civilian",46,10,.473,1.328,-.007,35],
  ["civilian",13,"civilian_f",105,12,.546,1.356,.004,-35],
  ["clubman",14,"clubman",66,12,.535,1.266,-.018,36],
  ["rock_slinger",15,"slinger",113,11,.478,1.183,-.009,-35],
  ["trail_scout",16,"scout",89,13,.693,1.349,-.006,-38],
  ["hearth_shaman",17,"shaman",83,12,.803,1.389,.089,-28],
  ["spiked_ram_cart",18,"spiked_ram_cart",42,23,2.689,.768,.041,32],
];

const server=await createServer({
  server:{host:"127.0.0.1",port:5689,hmr:false,watch:null},
  logLevel:"error",
});
await server.listen();
let browser;
try {
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||undefined,
    args:["--enable-unsafe-swiftshader",...JSON.parse(process.env.CHROMIUM_ARGS||"[]")],
  });
  const errors=[];
  const page=await browser.newPage({viewport:{width:1024,height:1024}});
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.route("**/studio.html",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><canvas></canvas>"}));
  await page.goto(server.resolvedUrls.local[0]+"studio.html");
  const frames=await page.evaluate(async cuts=>{
    const root=new URL("./",location.href).pathname;
    const T=await import(root+"node_modules/three/build/three.module.js");
    const {Age1UnitLayer}=await import(root+"src/render/age1/units/layer.ts");
    const {ColorGrade}=await import(root+"src/render/lighting/colorGrade.ts");
    const {DataRegistry}=await import(root+"src/sim/data/registry.ts");
    const {catalogFromRegistry}=await import(root+"src/render/renderConfig.ts");
    const {SCALE}=await import(root+"src/sim/math/fixed.ts");
    const registry=await DataRegistry.load(n=>fetch("/data/"+n).then(x=>x.json()));
    const catalog=catalogFromRegistry(registry);
    const canvas=document.querySelector("canvas"),size=innerWidth;
    const renderer=new T.WebGLRenderer({canvas,alpha:true,premultipliedAlpha:false});
    renderer.setSize(size,size,false);
    renderer.setClearColor(0,0);
    const layer=new Age1UnitLayer(new T.Scene(),undefined,"high");
    const scene=new T.Scene(),grade=new ColorGrade(size,size,false);
    grade.setSize(size,size,1);
    grade.project([{x:47,y:47},{x:49,y:47},{x:49,y:49},{x:47,y:49}],0);
    grade.light("noon",0);
    await layer.loaded;
    layer.setCivilization(0,registry.civilizations[0].id);
    layer.setArchitecture(["Hearth-Timber"]);
    layer.showSigns(false);
    layer.setView(7,45,catalog.lod,undefined,size);
    const ray=(yaw,pitch)=>{
      const y=T.MathUtils.degToRad(yaw), p=T.MathUtils.degToRad(pitch);
      return new T.Vector3(Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p));
    };
    const images=[];
    for(const [id,slot,name,yaw,pitch,span,height,offset,key] of cuts){
      const typeIndex=catalog.unitIdByTypeIndex.indexOf(id);
      if(typeIndex<0)throw Error("Missing "+id);
      const entity={slot,owner:0,typeIndex,posX:48*SCALE,posY:48*SCALE,hp:100,hpMax:100,flags:0,facing:0,cooldownTicks:0};
      layer.resetPlayback();
      layer.applySnapshot({tick:1,entities:[entity],buildings:[],resources:[],playerCivIndex:[0]},catalog);
      const batch=layer.batches.get(name==="civilian_f"?name:id);
      if(!batch?.vat.hearth||batch.opaque.count!==1)throw Error("Missing authored pose for "+id);
      const actor=batch.opaque;
      const matrix=new T.Matrix4();
      actor.getMatrixAt(0,matrix);
      const centre=new T.Vector3().setFromMatrixPosition(matrix);
      centre.y=height;
      centre.addScaledVector(ray(yaw+90,0),offset);
      const camera=new T.OrthographicCamera(-span*.5,span*.5,span*.5,-span*.5,.1,18);
      camera.position.copy(centre).addScaledVector(ray(yaw,pitch),7);
      camera.lookAt(centre);
      actor.material.uniforms.uSunDir.value.copy(ray(yaw+key,34));
      scene.add(actor);
      grade.render(renderer,scene,camera);
      if(!actor.visible||renderer.getContext().isContextLost())throw Error("Inactive "+id);
      images.push([name,canvas.toDataURL("image/png").split(",")[1]]);
      scene.remove(actor);
    }
    layer.dispose();
    grade.dispose();
    renderer.dispose();
    return images;
  },cuts);
  if(errors.length)throw Error(errors.join("\n"));
  const out="public/assets/age1/portraits";
  await mkdir(out,{recursive:true});
  for(const [name,base64] of frames){
    const pixels=await sharp(Buffer.from(base64,"base64")).resize(256,256,{kernel:"mitchell"}).png().toBuffer();
    const alpha=await sharp(pixels).extractChannel("alpha").stats();
    if(alpha.channels.at(-1).max<240)throw Error("Missing opaque surface on "+name);
    const webp=await sharp(pixels).webp({quality:94,alphaQuality:100,effort:6}).toBuffer();
    await writeFile(out+"/"+name+".webp",webp);
    console.log(name,webp.length,"bytes");
  }
} finally {
  await browser?.close();
  await server.close();
}
