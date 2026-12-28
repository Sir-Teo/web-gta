import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
/** A finger cannot hold a crosshair on a ped the way a mouse can: with the touch controls, Aim with a gun eases the
 * camera onto the selected ped, and the gun locks onto him. With the mouse the camera stays put. */
test.use({hasTouch:true});

// Use the same pedestrian type, source and priority for every intended target.
// A random street walker can be a gang member with a different Android weight.
async function stageTargets(page:Page,angles:number[]){
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.placePlayer(2470,g.groundAt(2470,1676,20)+.025,1676);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const ids=await page.evaluate(angles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position,inv=g.weapons().inventory;
  inv.give(22,34);inv.select(22);
  g.turnPlayer(Math.PI/2);g.render().yaw=-Math.PI/2;
  return angles.map(a=>m.peds.create(4,'MALE01',{x:p.x+9*Math.cos(a),y:-(p.z+9*Math.sin(a)),z:p.y}));
 },angles);
 await page.waitForFunction(ids=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.weapons().ready&&ids.every(id=>{
   const p=m.peds.entity(id);
   return p?.view.hasHitSpheres&&!p.collisionWait&&!p.collider.isSensor();
  });
 },ids);
 return page.evaluate(ids=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return ids.map(id=>{
   w.freezePedPosition(id,true);w.setPedIsTargetPriority(id,true);
   return {id,handle:m.peds.entity(id).collider.handle as number};
  });
 },ids);
}
for(const [touch,assist] of [[true,true],[true,false],[false,false]] as const)test(`aiming a pistol at a ped off the crosshair ${touch?assist?'locks on with the touch controls':'stays free with the touch free-aim setting':'stays free with the mouse'}`,async({page})=>{
 test.setTimeout(180000);
 if(touch&&!assist)await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({aimAssist:false})));const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`/?touch=${touch?1:0}`);await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 const [{handle}]=await stageTargets(page,[.2]);
 const state=()=>page.evaluate(()=>{const s=(window as any).__game.state();return {yaw:s.camera.yaw as number,player:s.player.position,lock:s.weapons.lock};});
 // A ped nine metres out, a fifth of a radian to the side of where the camera looks: well off the crosshair.
 const s=await state();
 if(touch&&assist){
  await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch'});
  await expect.poll(async()=>(await state()).lock,{timeout:5000}).toBe(handle);
  expect(Math.abs((await state()).yaw-s.yaw)).toBeGreaterThan(.05);
 }else if(touch){
  await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch'});await page.waitForTimeout(1500);
  const after=await state();expect(after.lock).toBeNull();expect(Math.abs(after.yaw-s.yaw)).toBeLessThan(.01);
 }else{
  await page.mouse.move(400,300);await page.mouse.down({button:'right'});await page.waitForTimeout(1500);
  const after=await state();await page.mouse.up({button:'right'});
  expect(after.lock).toBeNull();expect(Math.abs(after.yaw-s.yaw)).toBeLessThan(.01);
 }
 expect(errors).toEqual([]);
});
/** The mobile ports' lock-on switches targets with a swipe: a finger dragging the camera from the ped held onto another
 * close beside him (within the angle that would otherwise keep the first) leaves the crosshair on the second. */
test('a swipe moves the touch aim assist onto the next ped',async({page,context})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 // Slightly favour the right pedestrian initially. Equal angular scores
 // would depend on the order in which the two actors finished loading.
 const [{handle:right},{handle:left}]=await stageTargets(page,[.18,-.22]);
 expect(right).not.toBe(left);
 const state=()=>page.evaluate(()=>{const s=(window as any).__game.state();return {yaw:s.camera.yaw as number,player:s.player.position,lock:s.weapons.lock};});
 const s=await state();
 await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch'});
 await expect.poll(async()=>(await state()).lock,{timeout:5000}).toBe(right);
 // A finger on the look area drags left, a few pixels at a time, until the view faces the other ped; then lifts.
 const cdp=await context.newCDPSession(page),size=page.viewportSize()!,from={x:size.width*.75,y:size.height*.3};let x=from.x;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:5}]});
 for(let i=0;i<60&&(await state()).yaw<s.yaw+.17;i++){x-=4;await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:from.y,id:5}]});await page.waitForTimeout(30);}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await expect.poll(async()=>(await state()).lock,{timeout:5000}).toBe(left);
 await page.waitForTimeout(800);const after=await state();expect(after.lock).toBe(left);expect(after.yaw).toBeGreaterThan(s.yaw);
 expect(errors).toEqual([]);
});

test('touch aim assist follows the skinned torso during a surrender animation',async({page})=>{
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 const [{id}]=await stageTargets(page,[.12]);
 await page.evaluate(id=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(id);
  p.decisionMaker=6;
  p.view.playReaction('handscower',Infinity,false,p.view.reactionDuration('handscower')*.6);
 },id);
 await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch'});
 const sample=()=>page.evaluate(id=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(id);
  const torso=p.view.bonePosition(3),body=p.body.translation(),aim=g.render().aimAssist;
  const error=(at:{x:number;y:number;z:number})=>Math.hypot(torso.x-at.x,torso.y-at.y,torso.z-at.z);
  return {lock:g.weapons().lock?.handle===p.collider.handle,aimError:aim?error(aim):Infinity,bodyError:error(body)};
 },id);
 await expect.poll(async()=>(await sample()).aimError,{timeout:3000}).toBeLessThan(.07);
 expect((await sample()).bodyError).toBeGreaterThan(.15);
 await expect.poll(async()=>(await sample()).lock).toBe(true);
});
