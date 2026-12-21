import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const phone of ['a desktop','a phone without S3TC','a phone without S3TC or ASTC'] as const)test(`streets drawn in batches look as they did drawn mesh by mesh, on ${phone}`,async({page})=>{
 test.setTimeout(120000);
 if(phone!=='a desktop')await page.addInitScript(astc=>{
  const {prototype}=WebGL2RenderingContext,get=prototype.getExtension,list=prototype.getSupportedExtensions,hidden=(n:string)=>n.includes('s3tc')||!astc&&n.includes('astc');
  prototype.getExtension=function(this:WebGL2RenderingContext,name:string){return hidden(name)?null:get.call(this,name as never);} as never;
  prototype.getSupportedExtensions=function(){return list.call(this)!.filter(n=>!hidden(n));};
 },phone==='a phone without S3TC');
 await page.goto('/');
 const start=page.getByRole('button',{name:'Explore San Andreas',exact:true});
 await expect(start).toBeEnabled({timeout:60000});await start.click();await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await page.waitForTimeout(3000);
 const result=await page.evaluate(()=>{
  const r=(window as any).__game.render(),{terrainGroups,renderer}=r,gl=renderer.getContext(),{batches}=terrainGroups,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  // One frame of the street, whatever the game does meanwhile: nothing moves between these.
  const shot=(enabled:boolean)=>{
   batches.enabled=enabled;renderer.info.autoReset=false;renderer.info.reset();
   terrainGroups.draw(r.terrainRoot,r.camera,()=>renderer.render(r.scene,r.camera));
   const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const {calls,triangles}=renderer.info.render;renderer.info.autoReset=true;return {pixels,calls,triangles};
  };
  shot(true);
  const own=shot(false),batched=shot(true);let differ=0,far=0;
  for(let i=0;i<own.pixels.length;i+=4){
   const d=Math.max(...[0,1,2].map(c=>Math.abs(own.pixels[i+c]-batched.pixels[i+c])));
   if(d)differ++;if(d>16)far++;
  }
  return {differ:differ/(w*h),far:far/(w*h),own:[own.calls,own.triangles],batched:[batched.calls,batched.triangles],error:gl.getError(),bytes:batches.stats.layers.bytes};
 });
 expect(result.error).toBe(0);
 // Placing the vertices ahead of the draw rounds an edge pixel here and there.
 expect(result.differ).toBeLessThan(.005);expect(result.far).toBeLessThan(.0005);
 expect(result.batched[1]).toBe(result.own[1]);
 // A quarter fewer in this open view, half in a built-up one.
 expect(result.batched[0]).toBeLessThan(result.own[0]*.85);
});
