/**
 * Finish the cart's cut of the existing craft sheet while the atlas is
 * still on the CPU. The hood has its own patch. The painted hoops align
 * with the moving battens, so nothing swims when the cart recoils.
 */
export function drawCartHide(ctx: CanvasRenderingContext2D, x: number, y: number, span: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(span/1024, span/1024);
  ctx.translate(512, 768);
  ctx.beginPath();
  ctx.rect(0,0,256,256);
  ctx.clip();
  let seed = 427;
  function next() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  ctx.fillStyle = "rgba(115,61,20,.16)";
  ctx.fillRect(0,0,256,256);
  // Rolled edges of overlapping rawhide strips, darker near the seam.
  for (let n = 0; n < 5; n++) {
    const left = n*51;
    const light = ctx.createLinearGradient(left,0,left+51,0);
    light.addColorStop(0, "rgba(31,12,5,.87)");
    light.addColorStop(.115, "rgba(74,32,11,.48)");
    light.addColorStop(.32, "rgba(246,204,139,.25)");
    light.addColorStop(.83, "rgba(149,85,40,.22)");
    light.addColorStop(.96, "rgba(255,221,157,.5)");
    light.addColorStop(1, "rgba(45,21,10,.6)");
    ctx.fillStyle = light;
    ctx.fillRect(left,0,51,256);
    for (let i = 0; i < 56; i++) {
      const u = left+next()*48, v = next()*260, len = 2+next()*71;
      ctx.beginPath();
      ctx.moveTo(u,v);
      ctx.quadraticCurveTo(u+next()*5-2,v+len*.6,u+next()*6-3,v+len);
      ctx.lineWidth = .5+next()*2;
      ctx.strokeStyle = i%3 ? "rgba(43,15,4,.21)" : "rgba(255,233,192,.35)";
      ctx.stroke();
    }
  }
  for (const z of [-.681,.255,.61]) {
    const v = 128 + 246*(z+.073)/1.466;
    const belt = ctx.createLinearGradient(0,v-15,0,v+16);
    belt.addColorStop(0,"rgba(25,13,7,0)");
    belt.addColorStop(.26,"#321d10");
    belt.addColorStop(.36,"#cf9a52");
    belt.addColorStop(.51,"#815231");
    belt.addColorStop(.7,"#361b0c");
    belt.addColorStop(1,"rgba(20,8,3,0)");
    ctx.fillStyle = belt;
    ctx.fillRect(0,v-15,256,31);
    ctx.fillStyle = "#ebce8e";
    for (let i=5; i<256; i+=12) ctx.fillRect(i,v-5,6,2);
  }
  ctx.restore();
}
