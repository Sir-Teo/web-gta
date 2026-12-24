import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
// CWeapon::TakePhotograph: the camera spends film and marks the peds it catches for HAS_CHAR_BEEN_PHOTOGRAPHED.
test('a photo spends film but a parked van shields a ped until it moves away',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await endStoryMission(page);
 await expect.poll(async()=>(await state()).pedestrians.people.some((p:any)=>!p.officer&&p.health>0),{timeout:60000}).toBe(true);
 await page.keyboard.press('Backquote');await page.locator('[data-weapon="43"]').click();
 await expect.poll(async()=>(await state()).weapons.ready).toBe(true);
 const photos=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.stats.get(166));
 const film=(await state()).weapons.clip;
 expect(await photos()).toBe(0);
 await page.mouse.move(720,450);await page.mouse.down({button:'right'});await page.waitForTimeout(1200);
 const id=await page.evaluate(()=>{const g=(window as any).__game,c=g.render().camera,d=c.getWorldDirection(c.position.clone()),p=c.getWorldPosition(c.position.clone());const s=g.state().player.position;return g.placePed(p.x+d.x*12,s.y,p.z+d.z*12);});
 expect(id).not.toBeNull();
 const marked=()=>page.evaluate(id=>((window as any).__game.pedestrians().people as any[]).find(q=>q.id===id)?.photographed??false,id);
 const shoot=async()=>{
  await page.mouse.down();await page.waitForTimeout(100);await page.mouse.up();
 };
 const van=await page.evaluate(()=>{
  const g=(window as any).__game,c=g.render().camera,d=c.getWorldDirection(c.position.clone()),p=c.getWorldPosition(c.position.clone());
  return g.missionForProfiling().vehicles.create(498,{x:p.x+d.x*6,y:-p.z-d.z*6,z:p.y-1.5},90);
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.body.isEnabled(),van);
 await page.evaluate(h=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,c=g.render().camera;
  const p=c.getWorldPosition(c.position.clone()),d=c.getWorldDirection(c.position.clone());
  w.freezeVehiclePosition(h,true);w.setCarCoordinatesNoOffset(h,p.x+d.x*6,-p.z-d.z*6,p.y+d.y*6);
 },van);
 await page.waitForTimeout(400);
 await page.screenshot({path:test.info().outputPath('blocked.png')});
 await shoot();
 await expect.poll(photos).toBe(1);
 await page.waitForTimeout(800);
 expect(await marked()).toBe(false);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.vehiclePosition(h);
  w.setCarCoordinatesNoOffset(h,p.x+25,p.y,p.z);
 },van);
 await page.waitForTimeout(1100);
 await page.screenshot({path:test.info().outputPath('clear.png')});
 await shoot();await page.mouse.up({button:'right'});
 await expect.poll(marked).toBe(true);
 expect((await state()).weapons.clip).toBe(film-2);
 expect(await photos()).toBe(2);
});

test('an authored snapshot gives one reward and stays collected after reload',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  if(!localStorage.getItem('web-gta.progress.v1'))localStorage.setItem('web-gta.progress.v1',JSON.stringify({
   version:1,money:2000,cityUnlocked:3,savedLocation:{x:-2591,y:150,z:13.2,heading:Math.PI,timeMinutes:720},
  }));
 });
 const enter=async()=>{
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
  await page.waitForFunction(()=>{
   const g=(window as any).__game,s=g?.state(),r=g?.missionForProfiling()?.runtime;
   return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&r?.game.stats.get(232)===50;
  },undefined,{timeout:45000});
 };
 const status=()=>page.evaluate(()=>{
  const g=(window as any).__game,{pickups,stats}=g.missionForProfiling().runtime.game;
  const snap=pickups.all.find((p:any)=>p.type===20&&p.position.x===-2591&&p.position.y===162);
  const listing=g.state().pickups.scripted.find((p:any)=>p.id===`script:${snap?.handle}`);
  return {money:g.sim.money,taken:stats.get(231),photos:stats.get(166),collected:snap?.collected,drawn:listing?.drawn??false};
 });
 await page.goto('/');await enter();
 await expect.poll(status).toEqual({money:2000,taken:0,photos:0,collected:false,drawn:false});

 const nightHint=()=>page.evaluate(()=>{
  const g=(window as any).__game,view=g.render(),camera=view.camera;
  const geometry=view.scene.getObjectByName('Native coronas').geometry;
  const point=camera.position.clone().set(-2591,15,-162);
  point.copy(point.clone().sub(camera.position).normalize().multiplyScalar(-1.5).add(point)).project(camera);
  const centers=geometry.getAttribute('center');
  for(let index=0;index<geometry.drawRange.count/6;index++){
   if(Math.hypot(centers.getX(index*4)-point.x,centers.getY(index*4)-point.y)<.012)return true;
  }
  return false;
 });
 await page.evaluate(()=>{const g=(window as any).__game;g.render().pitch=-.65;g.setTime(120);});
 await expect.poll(nightHint,{timeout:8000}).toBe(true);
 await test.info().attach('snapshot at night',{body:await page.screenshot(),contentType:'image/png'});
 await page.evaluate(()=>(window as any).__game.setTime(720));
 await expect.poll(nightHint,{timeout:8000}).toBe(false);

 await page.keyboard.press('Backquote');await page.locator('[data-weapon="43"]').click();
 await page.mouse.move(720,450);await page.mouse.down({button:'right'});
 await page.waitForFunction(()=>(window as any).__game.render().firstPerson==='camera');
 await page.evaluate(()=>{(window as any).__game.render().pitch=-.69;});
 await expect.poll(status).toEqual({money:2000,taken:0,photos:0,collected:false,drawn:true});
 await test.info().attach('snapshot in viewfinder',{body:await page.screenshot(),contentType:'image/png'});
 await page.mouse.down();await page.waitForTimeout(100);await page.mouse.up();await page.mouse.up({button:'right'});
 await expect.poll(status,{timeout:8000}).toEqual({money:2100,taken:1,photos:1,collected:true,drawn:false});
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).pickups)).toContain('1253:-2591.0,162.0,15.0');

 await page.reload();await enter();
 await expect.poll(status).toEqual({money:2100,taken:1,photos:1,collected:true,drawn:false});
 expect(errors).toEqual([]);
});
