import {test,expect,type Page} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';

async function clearPhotoScene(page:Page){
 await page.waitForFunction(()=>{
  const g=(window as any).__game,runtime=g?.missionForProfiling()?.runtime;
  if(!g?.pedestrians()?.catalog||!g.fleet()||!runtime||runtime.active.length<=2)return false;
  const fleet=g.fleet(),{game,world}=runtime;
  // The saved placement can unground CJ after the initial spawn.
  // Test camera.scm's IS_CHAR_STOPPED (176) in the same frame we freeze
  // him. A frozen midair ped cannot land to satisfy that command later.
  if(g.sceneForProfiling().controlsDisabled||!g.sim.player.grounded||!world.pedIsStopped(1))return false;
  // Nearby cars and gang fights can interrupt the script's requirement to stand still.
  game.carDensityMultiplier=0;
  game.pedDensityMultiplier=0;
  for(const car of fleet.cars)if(!car.missionCar&&!car.occupied)fleet.removeTrafficCar(car);
  g.pedestrians().removeAllRandomPeds();
  world.freezePedPosition(1,true);
  return true;
 },undefined,{timeout:90000});
}
/* camera.scm starts while CJ holds the camera and offers to have a nearby group member take his picture. */
test('beside a homie with the camera, CJ is offered his picture taken',async({page})=>{
 test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 // A saved game, so INTRO's opening is ended as it starts.
 await page.addInitScript(()=>{localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,money:0,savedLocation:{x:2510,y:-1680,z:13.2,heading:1,timeMinutes:720}}));});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await clearPhotoScene(page);
 const snapshot=()=>page.evaluate(()=>{const m=(window as any).__game.missionForProfiling(),s=m.snapshot();return {threads:s.threads.map((t:any)=>String(t.name).toLowerCase()),gaveUp:s.gaveUp,help:m.runtime.game.help.message};});
 // A Grove homie in CJ's group, a step from him.
 const homie=await page.evaluate(()=>{const m=(window as any).__game.missionForProfiling(),a=m.adapterRef,p=a.pedPosition(1);return m.peds.create(8,'FAM1',{x:p.x+1,y:p.y,z:p.z-1});});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),homie,{timeout:60000});
 await page.evaluate(h=>{const a=(window as any).__game.missionForProfiling().adapterRef;a.setGroupMember(a.getPlayerGroup(0),h);},homie);
 await page.evaluate(()=>{const w=(window as any).__game.weapons();w.inventory.give(43,36);w.inventory.select(43);});
 await expect.poll(async()=>(await snapshot()).threads,{timeout:60000}).toContain('camera');
 // Standing still beside him (within 1.5 of CJ, where a follower keeps further off), the script offers the picture.
 await expect.poll(async()=>{
  await page.evaluate(h=>{
   const g=(window as any).__game,p=g.sim.player.position,member=g.missionForProfiling().peds.entity(h);
   g.pedestrians().placeScriptedPed(member,{x:p.x+.9,y:p.y,z:p.z+.15,recoverFromOverlap:true});
  },homie);
  return (await snapshot()).help;
 },{timeout:40000}).toBe('CAM_001');
 expect((await snapshot()).gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

test('a script can show the camera sight before CJ has equipped a camera',async({page})=>{
 test.setTimeout(100000);
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,money:0,savedLocation:{x:2510,y:-1680,z:13.2,heading:1,timeMinutes:720},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await clearPhotoScene(page);
 const effect=(on:boolean)=>page.evaluate(on=>{
  const g=(window as any).__game,inv=g.weapons().inventory;
  g.missionForProfiling().adapterRef.setPhotoCameraEffect(on);
  return {selected:inv.selected,hasCamera:inv.owned.has(43)};
 },on);
 const sight=page.locator('.weapon-crosshair.native-scope.camera');
 expect(await effect(true)).toEqual({selected:0,hasCamera:false});
 await expect(sight).toBeVisible({timeout:10000});
 expect(await effect(false)).toEqual({selected:0,hasCamera:false});
 await expect(page.locator('.weapon-crosshair')).toBeHidden();
});

test('a street recruit takes and saves CJ’s picture while keeping his group membership',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,money:0,savedLocation:{x:2510,y:-1680,z:13.2,heading:1,timeMinutes:720},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await clearPhotoScene(page);
 const joined=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians(),p=g.sim.player.position;
  const {playerInfo,stats}=m.runtime.game;
  // Stage the respect and recruitment permission earned in the story.
  stats.set(68,400);stats.set(64,400);playerInfo.groupStuffDisabled=false;
  const homie=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   const spawned=crowd.spawnParkedDriver('FAM1',{x:p.x+.9,y:p.y,z:p.z+.4},0,1,undefined,resolve);
   if(!spawned)reject(new Error('The Families member could not be placed.'));
  });
  if(!homie)throw new Error('The Families member did not stream in.');
  (window as any).__photoRecruit=homie;
  const q=homie.actor.player.position;
  g.turnPlayer(Math.atan2(q.x-p.x,q.z-p.z));
  const result=g.groupButton(),inventory=g.weapons().inventory;
  inventory.give(43,36);inventory.select(43);
  return result;
 });
 expect(joined).toBe('joined');
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.adapterRef,p=g.sim.player.position;
  const homie=(window as any).__photoRecruit,group=world.getPlayerGroup(0),member=world.groupMember(group,0);
  g.pedestrians().placeScriptedPed(homie,{x:p.x+.9,y:p.y,z:p.z+.15,recoverFromOverlap:true});
  return {member:member===m.peds.handleOf(homie)&&world.pedIsInGroup(member,group),
   size:world.groupSize(group).members,missionPed:!!homie.mission,help:m.runtime.game.help.message};
 }),{timeout:25000}).toEqual({member:true,size:1,missionPed:false,help:'CAM_001'});
 await page.keyboard.press('Tab',{delay:130});
 const photoState=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),weapons=g.weapons(),homie=(window as any).__photoRecruit;
  const film=weapons.inventory.ammo.get(43);
  return {help:m.runtime.game.help.message,effect:weapons.photoCameraEffect,hasCamera:weapons.inventory.owned.has(43),
   frozen:!!homie.frozen,hidden:!!homie.hidden,film:film.clip+film.reserve};
 });
 await expect.poll(photoState,{timeout:10000}).toEqual({help:'CAM_002',effect:true,hasCamera:false,frozen:true,hidden:true,film:0});
 // SET_PHOTO_CAMERA_EFFECT still draws cameraCrosshair after the script
 // takes CJ's camera away. Wait for the replacement weapon to finish equipping.
 await page.waitForFunction(()=>{
  const w=(window as any).__game.weapons();
  return w.ready&&w.inventory.selected!==43;
 },undefined,{timeout:10000});
 const sight=page.locator('.weapon-crosshair.native-scope.camera');
 await expect(sight).toBeVisible();
 const layout=await sight.evaluate(el=>{
  const tiles=[...el.querySelectorAll('i')],rect=el.getBoundingClientRect();
  return {quarters:tiles.filter(t=>getComputedStyle(t).backgroundImage.startsWith('url("data:image/png')).length,
   width:rect.width,height:rect.height,side:Math.min(innerWidth,innerHeight)*.55,mask:getComputedStyle(el,'::before').boxShadow};
 });
 expect(layout).toMatchObject({quarters:4,mask:'none'});
 expect(layout.width).toBeCloseTo(layout.side,1);
 expect(layout.height).toBeCloseTo(layout.side,1);
 await page.screenshot({path:info.outputPath('group-photo.png')});
 const download=page.waitForEvent('download',{timeout:15000});
 await page.keyboard.press('Tab',{delay:130});
 const picture=await download;
 expect(picture.suggestedFilename()).toMatch(/^San-Andreas-.*\.png$/);
 expect(await picture.failure()).toBeNull();
 // camera.scm uses TAKE_PHOTO to export the frame. CJ never fired his camera.
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.stats.get(166))).toBe(0);
 await expect.poll(photoState,{timeout:10000}).toMatchObject({effect:false,hasCamera:true,frozen:false,hidden:false,film:36});
 await expect(page.locator('.weapon-crosshair')).toBeHidden();
 const dismissed=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.adapterRef,group=world.getPlayerGroup(0);
  const member=world.groupMember(group,0);
  g.pedestrians().disbandGroup();
  return {member:world.groupMember(group,0),inGroup:world.pedIsInGroup(member,group),size:world.groupSize(group).members};
 });
 expect(dismissed).toEqual({member:-1,inGroup:false,size:0});
 expect(errors).toEqual([]);
});
