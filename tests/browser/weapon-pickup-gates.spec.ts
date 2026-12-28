import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.beforeEach(async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 // Isolate the slot checks from the 1.5 s delay after firing (initial timestamp zero).
 await page.waitForFunction(()=>(window as any).__game.gameTimeMs()>2000);
});

for(const swap of [
 {label:'a zero-ammo nightstick for a bat',slot:1,held:3,ammo:0,model:336,next:5},
 {label:'night vision goggles for a parachute',slot:11,held:44,ammo:1,model:371,next:46},
]){
 test('CJ must confirm swapping '+swap.label,async({page})=>{
  const handle=await page.evaluate(({held,ammo,model})=>{
   const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
   w.givePedWeapon(1,held,ammo);
   return game.pickups.createPickup(model,3,w.pedPosition(1),1) as number;
  },swap);
  expect(handle).toBeGreaterThan(0);
  const inspect=()=>page.evaluate(({handle,slot})=>{
   const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
   return {...w.pedWeaponInSlot(1,slot),collected:game.pickups.hasBeenCollected(handle)};
  },{handle,slot:swap.slot});
  await expect(page.locator('.help-box')).toContainText(/press tab to .*weapon/i,{timeout:10000});
  expect(await inspect()).toMatchObject({type:swap.held,ammo:swap.ammo,collected:false});
  await page.keyboard.press('Tab');
  await page.waitForFunction(({slot,next})=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponInSlot(1,slot).type===next,swap,{timeout:10000});
  expect(await inspect()).toMatchObject({type:swap.next,model:swap.model,collected:true});
 });
}

test('CJ can collect more rifle ammo while wearing a jetpack',async({page})=>{
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedWeapon(1,33,8);
  w.givePedScriptedTask(1,{kind:'jetpack'},0x7a7);
 });
 await page.waitForFunction(()=>(window as any).__game.state().jetPack?.worn);
 const pickup=await page.evaluate(()=>{
  const {world:w,game}=(window as any).__game.missionForProfiling().runtime;
  return {before:w.pedWeaponAmmo(1,33),handle:game.pickups.createPickup(357,3,w.pedPosition(1),4)};
 });
 expect(pickup.before).toBe(8);
 expect(pickup.handle).toBeGreaterThan(0);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,33)),{timeout:10000}).toBe(12);
 expect(await page.evaluate(h=>{
  const g=(window as any).__game;
  return {worn:g.state().jetPack?.worn,collected:g.missionForProfiling().runtime.game.pickups.hasBeenCollected(h)};
 },pickup.handle)).toEqual({worn:true,collected:true});
});

test('an empty pistol slot waits 1.5 seconds after the last firing frame of the sawn-off',async({page})=>{
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,{world:w,game}=g.missionForProfiling().runtime,inv=g.weapons().inventory;
  w.givePedWeapon(1,26,6);
  inv.select(26);
  const empty=inv.inSlot(2)===undefined,skill=inv.skill(),start=g.gameTimeMs();
  const fired=inv.fireAtMarker(),handle=game.pickups.createPickup(346,3,w.pedPosition(1),9);
  let sawFiring=false;
  while(!inv.owned.has(22)&&g.gameTimeMs()-start<3000){
   await new Promise(requestAnimationFrame);
   if(inv.firingAfterUpdate)sawFiring=true;
  }
  return {empty,skill,fired,sawFiring,elapsed:g.gameTimeMs()-start,collected:game.pickups.hasBeenCollected(handle),
   owned:inv.owned.has(22),pistol:w.pedWeaponAmmo(1,22),shotgun:w.pedWeaponAmmo(1,26)};
 });
 expect(result).toMatchObject({empty:true,skill:0,fired:true,sawFiring:true,collected:true,owned:true,pistol:9,shotgun:5});
 // The sawn-off's 264 ms deadline gives a last firing sample around 233–250 ms.
 // Collection checks the slot once in six game frames.
 expect(result.elapsed).toBeGreaterThanOrEqual(1700);
 expect(result.elapsed).toBeLessThan(3000);
});
