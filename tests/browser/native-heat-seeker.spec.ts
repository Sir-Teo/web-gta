import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// CCam::Process_Rocket for the heat seeker: PickTargetForHeatSeekingMissile marks a car ahead, and the crosshair
// locks (red) after 1.5 s on the same target in sight. FireProjectile then sends a homing rocket at it.
test('the heat seeker marks a car ahead, loses it behind a container and fires after a fresh lock',async({page},info)=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 // The intro's script clears the area (ClearExcitingStuffFromArea takes every projectile and the cars near it); end it.
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(2480,12.6,1668));await page.waitForTimeout(300);
 await page.keyboard.press('Backquote');await page.locator('[data-weapon="36"]').click();await expect.poll(async()=>(await state()).weapons.ready).toBe(true);
 await page.mouse.move(720,450);await page.mouse.down({button:'right'});
 await expect.poll(async()=>(await state()).camera.firstPerson).toBe('rocketHs');
 // The car parks 14 units along the heat-seeker camera's own line. Every other vehicle is made untargetable, as
 // VEHICLE_CAN_BE_TARGETTED_BY_HS_MISSILE does: streaming traffic up the street can be in view too, and once marked it
 // would stay preferred.
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),cam=w.lockCamera,p=g.state().player.position;
  const l=Math.hypot(cam.direction.x,cam.direction.z),dx=cam.direction.x/l,dz=cam.direction.z/l;
  g.placeCar(p.x+dx*14,13.3,p.z+dz*14,Math.atan2(dx,dz));
  (window as any).__hsOnly=setInterval(()=>{
   const n=g.state().nativeCar,f=w.fleet();if(!n||!f)return;
   for(const v of [...f.cars,...f.boats,...(f.bikes??[]),...(f.planes??[])]){const t=(v.car?.body??v.body).translation();v.hsTargetable=t.x===n.position.x&&t.z===n.position.z;}
  },50);
 });
 const ours=()=>page.evaluate(()=>{const g=(window as any).__game,w=g.weapons(),n=g.state().nativeCar;return w.hsLock.marked!==undefined&&!!n&&w.heatSeekBody(w.hsLock.marked)?.translation().x===n.position.x;});
 await expect.poll(ours,{timeout:5000}).toBe(true);
 // Check the weapon clock, independent of how quickly the browser renders.
 await expect.poll(async()=>(await state()).weapons.heatSeek.locked,{timeout:15000}).toBe(true);
 const cover=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),target=w.hsLock.marked,p=w.playerOrigin(),q=w.heatSeekBody(target).translation();
  const mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2,z:(p.z+q.z)/2};
  const objects=g.missionForProfiling().runtime.game.objects;
  const box=objects.create('KMB_CONTAINER_RED',{x:mid.x,y:-mid.z,z:mid.y},{external:false,missionCleanup:false});
  objects.freezePosition(box.handle,true);
  return {handle:box.handle,target,mid,lockAge:Math.floor(w.nowMs)-w.hsLock.pressedTime};
 });
 expect(cover.lockAge).toBeGreaterThanOrEqual(1501);
 // Wait for the streamed COL to actually cover the CJ-to-vehicle sight line.
 await page.waitForFunction(({handle,target})=>{
  const g=(window as any).__game,b=g.scriptObjectViews().bodyOf(handle),w=g.weapons();
  if(!b)return false;
  const origin=w.playerOrigin(),q=w.heatSeekBody(target).translation();
  const dir={x:q.x-origin.x,y:q.y-origin.y,z:q.z-origin.z};
  for(let i=0;i<b.numColliders();++i){
   const t=b.collider(i).castRay({origin,dir},1,true);
   if(t>0&&t<1)return true;
  }
  return false;
 },cover,{timeout:15000});
 const blocked=await page.evaluate(async({target,handle})=>{
  const g=(window as any).__game,w=g.weapons(),start=w.nowMs;
  while(w.nowMs-start<100)await new Promise(requestAnimationFrame);
  const sample={...w.snapshot().heatSeek,preferred:w.hsLock.lastTarget??null,
   stillEligible:w.heatSeekCandidates().some((c:any)=>c.key===target&&c.targetable&&c.health>0),at:w.nowMs};
  g.missionForProfiling().runtime.game.objects.remove(handle);
  return sample;
 },cover);
 expect(blocked).toMatchObject({target:null,preferred:null,locked:false,stillEligible:true});
 await page.waitForFunction(t=>(window as any).__game.weapons().hsLock.marked===t,cover.target,{timeout:10000});
 const regained=await page.evaluate(()=>{
  const w=(window as any).__game.weapons();
  return {...w.snapshot().heatSeek,since:w.hsLock.pressedTime};
 });
 expect(regained).toMatchObject({target:cover.target,locked:false});
 expect(regained.since).toBeGreaterThanOrEqual(Math.floor(blocked.at));
 await page.waitForFunction(()=>(window as any).__game.weapons().snapshot().heatSeek.locked,undefined,{timeout:15000});
 const lockAge=await page.evaluate(()=>Math.floor((window as any).__game.weapons().nowMs))-regained.since;
 expect(lockAge).toBeGreaterThanOrEqual(1501);
 const before=(await state()).weapons.explosions;
 await page.keyboard.press('ControlLeft');
 const missile=await (await page.waitForFunction(()=>{
  const p=(window as any).__game.weapons().projectiles.find((p:any)=>p.weapon===36&&p.byPlayer);
  return p&&{kind:p.kind,target:p.target};
 },undefined,{timeout:10000})).jsonValue();
 await info.attach('heat-seeker-lock.json',{body:JSON.stringify({cover,blocked,regained,lockAge,missile}),contentType:'application/json'});
 expect(missile).toEqual({kind:'guided',target:cover.target});
 // The heat-seeker leaves at 0.2 units a frame (10 a second) and homes in: about a second and a half of game time to the
 // car, which the headless game takes longer over.
 await expect.poll(async()=>(await state()).weapons.explosions,{timeout:20000}).toBeGreaterThan(before);
 await page.mouse.up({button:'right'});
 await expect.poll(async()=>(await state()).weapons.heatSeek.target).toBeNull();
 await page.evaluate(()=>clearInterval((window as any).__hsOnly));
 expect(errors).toEqual([]);
});
