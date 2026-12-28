import {readFileSync} from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const script=readFileSync('public/play/world/files/scripts/main.scm');
const op=(offset:number,size:number)=>[...script.subarray(offset,offset+size)];
const query=op(1842488,5); // DSKOOL reads the active mode into local 60 before choosing its camera transition.
const far=op(906309,4),medium=op(916129,4),tweak=op(906132,20),reset=op(916717,2); // SMOKE3
const disable=op(2072570,4),enable=op(2075909,4); // CASINO1

async function command(page:Page,...instructions:number[][]){
 return page.evaluate(async bytes=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const path='/src/engine/ScmThread.ts',{ScmThread}=await import(/* @vite-ignore */path);
  const locals=new DataView(new ArrayBuffer(64*4));
  const t=new ScmThread(Uint8Array.from(bytes),0,0,locals,{game:r.game,world:r.world},r.scriptSpace);
  if(t.run(g.gameTimeMs())!=='terminated')throw new Error('Camera fragment did not finish.');
  return locals.getInt32(60*4,true);
 },[...instructions.flat(),...query,0x4e,0]);
}
async function view(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,r=g.render(),c=r.camera;
  return {mode:r.cameraSettings.vehicle,bumper:r.bumperView,fov:r.fov,
   pitch:Math.asin(-c.getWorldDirection(c.position.clone()).y),inputPitch:r.pitch,
   desired:r.boomLength,actual:r.followDistance,model:g.fleet().occupiedBike?.modelId,
   saved:JSON.parse(localStorage.getItem('grove-camera-v1')!),faults:g.state().subsystemFaults};
 });
}
async function ride(page:Page,id:number){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const handle=await page.evaluate(id=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(id,{x:p.x+2,y:-p.z-2,z:-100},180);
 },id);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),handle);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.warpPedIntoCar(1,h);w.freezeVehiclePosition(h,true);
 },handle);
 await expect.poll(async()=>(await view(page)).model).toBe(id);
}
test('SMOKE3 sets and clears the Sanchez angle, DSKOOL sees the live view and CASINO1 exits first person',async({page},info)=>{
 test.setTimeout(100000);
 await page.addInitScript(()=>localStorage.setItem('grove-camera-v1',JSON.stringify({foot:'near',vehicle:'bumper'})));
 await ride(page,468);
 await expect.poll(async()=>(await view(page)).fov).toBe(60);
 expect(await command(page)).toBe(0);
 expect(await command(page,tweak,far)).toBe(3);
 await expect.poll(async()=>(await view(page)).mode).toBe('far');
 await expect.poll(async()=>(await view(page)).desired).toBeGreaterThan(9);
 const chase=await view(page);
 expect(chase.bumper).toBe(false);expect(chase.fov).not.toBe(60);
 expect(chase.saved).toEqual({foot:'near',vehicle:'bumper'});
 await page.screenshot({path:info.outputPath('sanchez.png')});
 expect(await command(page,reset)).toBe(3);
 await expect.poll(async()=>chase.pitch-(await view(page)).pitch).toBeCloseTo(.12,4);
 const clean=await view(page);
 expect(clean.inputPitch).toEqual(chase.inputPitch);
 expect(await command(page,medium)).toBe(2);
 await expect.poll(async()=>(await view(page)).desired).toBeLessThan(8);
 expect((await view(page)).saved.vehicle).toBe('bumper');
 for(const zoom of [3,0]){
  await page.keyboard.press('KeyV');
  await expect.poll(()=>command(page)).toBe(zoom);
 }
 await expect.poll(async()=>(await view(page)).fov).toBe(60);
 expect(await command(page,disable)).toBe(2);
 await expect.poll(async()=>(await view(page)).bumper).toBe(false);
 expect(await command(page,enable)).toBe(2);
 await expect.poll(async()=>(await view(page)).mode).toBe('medium');
 const exit=await view(page);
 expect(exit.saved.vehicle).toBe('bumper');expect(exit.bumper).toBe(false);
 expect(exit.faults).toEqual([]);
 console.log({chase,clean,exit});
});
test('the train chase tweak leaves a different motorbike alone',async({page})=>{
 test.setTimeout(90000);
 await ride(page,461);
 const before=await view(page);
 expect(await command(page,tweak)).toBe(2);
 await page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
 const after=await view(page);
 expect(after.pitch).toBeCloseTo(before.pitch,5);
 expect(after.faults).toEqual([]);
});

test('a narrow script shot leaves the follow camera at normal riding distance on return',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:844,height:390});
 await ride(page,468);
 const sample=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.render(),runtime=g.missionForProfiling().runtime,c=runtime.game.camera;
  const wait=async(ms:number)=>{
   const start=g.gameTimeMs();
   while(g.gameTimeMs()-start<ms)await new Promise(requestAnimationFrame);
  };
  await wait(1300);
  const before=r.boomLength;
  c.setCamPositionForFixedMode({x:2510,y:-1680,z:21},{x:0,y:0,z:0});
  c.takeControlNoEntity({x:2510,y:-1670,z:21},2,1);
  c.lerpFOV(20,20,5000,false,g.gameTimeMs());
  await wait(1100);
  const shot=r.fov,hidden=r.boomLength;
  c.initialiseScriptableComponents();
  c.restoreWithJumpCut(runtime.world.playerCameraState());
  await wait(100);
  return {before,hidden,shot,after:r.boomLength,fov:r.fov,errors:g.state().subsystemFaults};
 });
 expect(sample).toMatchObject({shot:20,fov:70,errors:[]});
 expect(Math.abs(sample.hidden-sample.before)).toBeLessThan(.1);
 expect(Math.abs(sample.after-sample.before)).toBeLessThan(.1);
});

test('the medium desktop camera shows the whole rear tyre of the BMX after the transition',async({page},info)=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 await ride(page,481);
 const sample=await page.evaluate(async()=>{
  const g=(window as any).__game,b=g.fleet().occupiedBike,r=g.render(),start=g.gameTimeMs();
  while(g.gameTimeMs()<start+2400)await new Promise(requestAnimationFrame);
  const p=b.body.translation(),q=b.body.rotation();
  const wheels=b.wheelSupports.map(({center,radius}:any)=>{
   const point=r.camera.position.clone().set(center.x,center.z,-center.y).applyQuaternion(q).add(p);
   point.y-=radius;
   return {rear:-center.y,bottom:center.z-radius,y:point.project(r.camera).y};
  });
  return {wheels,bounds:b.nativeBody.boundsMin,base:b.baseOffset,boom:r.boomLength,actual:r.followDistance};
 });
 console.log(JSON.stringify(sample));
 await page.screenshot({path:info.outputPath('mounted-desktop.png')});
 for(const wheel of sample.wheels)expect(wheel.y).toBeGreaterThan(-.95);
});
