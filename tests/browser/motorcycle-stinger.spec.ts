import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

test('STEAL5 player strip bursts a moving PCJ-600 once per axle',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {missions,objectNames}=readScmHeader(bytes),{start}=missions[70];
 expect(start).toBe(1800608);
 // Preserve the original relative branch addresses, stop at the target-driver block.
 const code=[...bytes.subarray(start,start+5968),0x4e,0];
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const id=await page.evaluate(async({code,model})=>{
  const path='/src/engine/ScmThread.ts',{ScmThread}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const id=w.createCar(461,2495,-1687,13.35);
  await m.vehicles.whenSettled(id);w.setVehicleHeading(id,270);w.warpPedIntoCar(1,id);
  const bike=m.vehicles.entity(id),strip=r.game.objects.create(model,{x:2501,y:-1687,z:12.55},{external:false,missionCleanup:false});
  let pops=0;
  const onPop=bike.onTyreBurst;bike.onTyreBurst=()=>{pops++;onPop?.();};
  const space=new Uint8Array(code),locals=new DataView(new ArrayBuffer(1024));
  locals.setInt32(36*4,strip.handle,true);
  g.checkStrip=()=>{
   const t=new ScmThread(space,5735,0,locals,{world:w,game:r.game},r.scriptSpace);
   t.run(g.gameTimeMs(),64,1);
   const p=w.vehiclePosition(id),v=bike.body.linvel();
   return {model,x:p.x,y:p.y,speed:Math.hypot(v.x,v.z),pops,occupied:bike.occupied,tyres:[0,1,2,3,4].map(i=>w.vehicleTyreIsBurst(id,i))};
  };
  return id;
 },{code,model:objectNames[237]});
 await page.waitForFunction(id=>(window as any).__game.missionForProfiling().vehicles.entity(id)?.occupied,id);
 const before=await page.evaluate(()=>(window as any).__game.checkStrip());
 console.log('approach',before);expect(before.pops).toBe(0);
 await page.keyboard.down('KeyW');
 const pass=await page.evaluate(async()=>{
  const g=(window as any).__game,frames=[],start=performance.now();
  do{
   await new Promise(requestAnimationFrame);
   const frame=g.checkStrip();frames.push(frame);
   if(frame.x>2504||!frame.occupied)break;
  }while(performance.now()-start<6000);
  return {first:frames.find(f=>f.pops),last:frames.at(-1)};
 });
 await page.keyboard.up('KeyW');
 console.log('crossing',pass);
 expect(pass.first?.x).toBeGreaterThanOrEqual(2500.5);
 expect(pass.first?.x).toBeLessThanOrEqual(2501.5);
 expect(pass.first?.tyres).toEqual([true,true,true,true,true]);
 expect(pass.last.pops).toBe(2);expect(pass.last.occupied).toBe(true);
 expect(pass.last.x).toBeGreaterThan(2504);expect(pass.last.speed).toBeGreaterThan(1);
 expect(errors).toEqual([]);
});
