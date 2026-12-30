/**
 * Regenerate the Hearth building, deposit and cart portraits from the game
 * meshes. Run with node tools/hearth-cards.mjs after installing Playwright's
 * Chromium. CHROMIUM_PATH may point to a local Chromium executable.
 */
import { createServer } from "vite";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const server = await createServer({ server: { host: "127.0.0.1", port: 5687 }, logLevel: "error" });
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--enable-unsafe-swiftshader", ...JSON.parse(process.env.CHROMIUM_ARGS || "[]")],
  });
  const page = await browser.newPage();
  page.on("pageerror", e => console.error(e));
  page.on("console", m => { if (m.type() === "error") console.error(m.text()); });
  await page.route("**/studio.html", r => r.fulfill({ contentType:"text/html", body:"<!doctype html><body></body>" }));
  await page.goto(server.resolvedUrls.local[0] + "studio.html");
  const images = await page.evaluate(async () => {
    const root = new URL("./", location.href).pathname;
    const T = await import(root+"node_modules/three/build/three.module.js");
    const { buildAge1BuildingKit, createAge1BuildingMaterial, loadAge1BuildingAtlas } =
      await import(root+"src/render/age1/index.ts");
    const { cartAssembly } = await import(root+"src/render/age1/units/ramCart.ts");
    const { supplyKit,timberKit } = await import(root+"src/render/age1/supplies.ts");
    const renderer = new T.WebGLRenderer({ alpha:true, antialias:true, preserveDrawingBuffer:true });
    renderer.setSize(256,256);
    const scene = new T.Scene();
    const cam = new T.OrthographicCamera(-1,1,1,-1,.1,80);
    const material = createAge1BuildingMaterial();
    await new Promise(resolve => loadAge1BuildingAtlas(material,root,resolve));
    for(let i=0;i<60 && !material.uniforms.uHasNatural.value;i++)
      await new Promise(resolve=>setTimeout(resolve,25));
    if(!material.uniforms.uHasNatural.value) throw Error("The building atlas is unavailable");
    const cards={};
    function render(id,object,yaw=.61,pitch=.52) {
      scene.add(object);
      object.updateMatrixWorld(true);
      const bounds=new T.Box3().setFromObject(object,true);
      const center=bounds.getCenter(new T.Vector3());
      cam.position.set(Math.sin(yaw)*10,Math.tan(pitch)*10,Math.cos(yaw)*10).add(center);
      cam.lookAt(center);
      cam.updateMatrixWorld();
      const projected=new T.Box3(),pt=new T.Vector3();
      object.traverse(obj=>{
        if(!obj.geometry)return;
        const attr=obj.geometry.getAttribute("position");
        for(let i=0;i<attr.count;i++){
          pt.fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
          projected.expandByPoint(pt);
        }
      });
      const {x,y}=projected.getCenter(new T.Vector3());
      const s=projected.getSize(new T.Vector3());
      const half=Math.max(s.x,s.y)*.536;
      cam.left=x-half;cam.right=x+half;cam.top=y+half;cam.bottom=y-half;
      cam.updateProjectionMatrix();
      renderer.render(scene,cam);
      if(renderer.getContext().getError()) throw Error("WebGL error for "+id);
      cards[id]=renderer.domElement.toDataURL("image/webp",.92).split(",")[1];
      scene.remove(object);
    }
    function mesh(geo) {
      geo.setAttribute("instanceTeamColor",new T.InstancedBufferAttribute(new Float32Array([.045,.16,.91]),3));
      const m=new T.InstancedMesh(geo,material,1);
      m.setMatrixAt(0,new T.Matrix4());
      m.frustumCulled=false;
      return m;
    }
    const buildings=await fetch(root+"data/buildings.json").then(r=>r.json());
    for(const b of buildings.filter(b=>b.age===1)){
      const [w,h]=b.footprint.split("x").map(Number);
      const m=mesh(buildAge1BuildingKit(b.id,w,h).close);
      render(b.id,m,b.id==="home_base"?.27:.62);
    }
    for (const id of ["food","water","stone","gold","copper"]) render(id,mesh(supplyKit(id).close));
    render("wood",mesh(timberKit("logPiles").close),.84,.56);
    const {root:ram}=cartAssembly(material.uniforms.uNatural.value);
    ram.traverse(obj=>{
      if (obj.material?.name==="team_color") obj.material.color.setHex(0x244fb2);
    });
    render("spiked_ram_cart",ram,-1.03,.39);
    const { sheepGeometry }=await import(root+"src/render/age1/units/sheep.ts");
    const { loadAge1GltfKit }=await import(root+"src/render/age1/units/gltfKits.ts");
    const deer=await loadAge1GltfKit("deer");
    if(!deer) throw Error("The deer mesh is unavailable");
    const pelt=new T.MeshStandardMaterial({vertexColors:true,roughness:.85});
    const sun=new T.DirectionalLight(0xffedcd,2.4);
    sun.position.set(1,3,2);
    scene.add(sun,new T.HemisphereLight(0xfff8ef,0xe4cfa4,1.58));
    render("sheep",new T.Mesh(sheepGeometry(),pelt),.51,.27);
    render("deer",new T.Mesh(deer.kit.close,pelt),.51,.27);
    return cards;
  });
  const dir="public/assets/age1/portraits";
  await mkdir(dir,{recursive:true});
  for(const [id,value] of Object.entries(images)) await writeFile(dir+"/"+id+".webp",Buffer.from(value,"base64"));
  console.log("Generated",Object.keys(images).length,"Hearth portraits");
} finally {
  await browser?.close();
  await server.close();
}
