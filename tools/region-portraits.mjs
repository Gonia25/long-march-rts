/** Render the fifteen Hearth portraits used by the quick match chooser.
 * Run node tools/region-portraits.mjs from the project root. */
import { createServer } from "vite";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const server = await createServer({ server: { host: "127.0.0.1", port: 5689 }, logLevel: "error" });
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/council.html", r => r.fulfill({ contentType:"text/html", body:"<!doctype html><body></body>" }));
  await page.goto(server.resolvedUrls.local[0] + "council.html");
  const cards = await page.evaluate(async () => {
    const root=new URL("./",location.href).pathname;
    const T=await import(root+"node_modules/three/build/three.module.js");
    const { buildAge1BuildingKit, createAge1BuildingMaterial, loadAge1BuildingAtlas } =
      await import(root+"src/render/age1/index.ts");
    const { HOMELAND } = await import(root+"src/render/age1/traditions.ts");
    const { HearthFireLayer }=await import(root+"src/render/age1/hearthFire.ts");
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(448,448);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    const material=createAge1BuildingMaterial();
    await new Promise(resolve=>loadAge1BuildingAtlas(material,root,resolve));
    for(let i=0;i<100 && !material.uniforms.uHasNatural.value;i++)
      await new Promise(resolve=>setTimeout(resolve,35));
    if(!material.uniforms.uHasNatural.value)throw new Error("Missing roof texture");
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-2.87,2.87,2.87,-2.87,.1,80);
    camera.position.set(12.1,10.5,8.36);
    camera.lookAt(0,1.52,0);
    const sun=new T.DirectionalLight(0xffedcd,2.66);
    sun.position.set(-7.4,6.6,3.8);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.bias=-.0001;
    sun.shadow.normalBias=.018;
    scene.add(sun,new T.HemisphereLight(0xfff4dc,0x7a9a4c,.88));
    const { EMBLEM_IDS }=await import(root+"src/render/age1/emblems.ts");
    const civs=await fetch(root+"data/civilizations.json").then(r=>r.json());
    const cards={};
    for(const civ of civs) {
      const style=civ.architecture_set;
      if(!HOMELAND[style])throw new Error("Missing architectural style for "+civ.id);
      const {close}=buildAge1BuildingKit("home_base",4,4,"complete",style);
      const idx=EMBLEM_IDS.indexOf(civ.id);
      close.setAttribute("instanceTeamColor",new T.InstancedBufferAttribute(new Float32Array([.045,.16,.91,idx+1]),4));
      const lodge=new T.InstancedMesh(close,material,1);
      lodge.setMatrixAt(0,new T.Matrix4().makeRotationY(.79));
      lodge.receiveShadow=lodge.castShadow=true;
      const hearth=new HearthFireLayer("high");
      hearth.applySnapshot({buildings:[{tileX:-2,tileY:-2,owner:0,typeIndex:0,buildProgress:65536}]},
        {buildingIdByTypeIndex:["home_base"],buildings:[{id:"home_base",footprintW:4,footprintH:4}]},[style]);
      hearth.update(.765);
      hearth.group.children.at(-1).visible=false;
      scene.add(lodge,hearth.group);
      renderer.render(scene,camera);
      if(renderer.getContext().getError())throw new Error("WebGL error for "+style);
      cards[civ.id]=renderer.domElement.toDataURL("image/webp",.90).split(",")[1];
      scene.remove(lodge,hearth.group);
      hearth.dispose();
      close.dispose();
      lodge.dispose();
    }
    return cards;
  });
  if(errors.length)throw new Error(errors.join("\n"));
  const dir="public/assets/age1/regions";
  await mkdir(dir,{recursive:true});
  for(const [name,data] of Object.entries(cards))await writeFile(dir+"/"+name+".webp",Buffer.from(data,"base64"));
  console.log("Generated",Object.keys(cards).length,"regional Hearth portraits");
} finally {
  await browser?.close();
  await server.close();
}
