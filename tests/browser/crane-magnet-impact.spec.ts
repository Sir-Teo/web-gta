import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a crane magnet resting on the roof does not repeatedly smash the car',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1551,120,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),id=m.runtime.globals.getInt32(10916,true);
  const hook=m.ropes.find(id)?.hook;
  return !g.state().terrainHold&&hook&&g.scriptObjectViews().bodyOf(hook.handle)?.isEnabled();
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,views=g.scriptObjectViews();
  const arm=r.globals.getInt32(10916,true),rope=m.ropes.find(arm),hook=r.game.objects.at(rope.hook.handle);
  const id=w.createCar(589,hook.position.x,hook.position.y,3.25),car=await m.vehicles.whenSettled(id);
  // Lower the actual dock magnet onto a stationary Club. Let it pick up the car,
  // then release without raising the hook. The magnet stays in contact with the roof.
  const spawned=g.gameTimeMs();
  while(g.gameTimeMs()-spawned<5000&&(car.wheelsOnGround!==4||Math.abs(car.car.body.linvel().y)>.05))
   await new Promise(requestAnimationFrame);
  const wheels=car.wheelsOnGround;
  w.setRopeHeightForObject(arm,.16);
  const start=g.gameTimeMs();
  while(rope.carried?.handle!==id&&g.gameTimeMs()-start<9000)await new Promise(requestAnimationFrame);
  const picked=rope.carried?.kind==='vehicle'&&rope.carried.handle===id;
  if(!picked)throw Error(JSON.stringify({wheels,car:w.vehiclePosition(id),hook:hook.position,load:rope.carried,enabled:views.bodyOf(hook.handle)?.isEnabled()}));
  const before=car.health;
  w.releaseEntityFromRopeForObject(arm);
  const release=g.gameTimeMs();
  let contacts=0,peak=0;
  while(g.gameTimeMs()-release<1400){
   await new Promise(requestAnimationFrame);
   if(car.stepBodyContacts.has(views.bodyOf(hook.handle).handle))contacts++;
   peak=Math.max(peak,car.damageIntensity);
  }
  return {wheels,picked,before,after:car.health,contacts,peak,model:hook.model,free:!rope.carried};
 });
 expect(result).toMatchObject({wheels:4,picked:true,before:1000,after:1000,model:'INDUS_MAGNET',free:true});
 expect(result.contacts).toBeGreaterThan(3);
 expect(result.peak).toBeLessThan(1400/1500*25);
});
