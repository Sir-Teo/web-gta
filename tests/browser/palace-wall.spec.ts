import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const model of [400,601]){
 test('the palace wall checks the ramming vehicle model '+model,async({page})=>{
  test.setTimeout(95000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:65000});
  await endStoryMission(page);
  await page.evaluate(()=>(window as any).__game.placePlayer(2507,36,1273));
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.sim.player.grounded&&!g.state().terrainHold&&g.sim.collisionLoaded(2522,1273);
  });
  const wall=await page.evaluate(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects;
   const h=r.globals.getInt32(10884,true),initial=objects.at(h);
   const {model,position}=initial;
   // FINALEA 2623662..2623710 replaces INITIAL's collision-disabled wall.
   objects.remove(h);
   const o=objects.create(model,position,{external:false,missionCleanup:true});
   r.globals.setInt32(10884,o.handle,true);
   objects.setHealth(o.handle,100);
   objects.setCollisionDamageEnabled(o.handle,false);
   objects.freezePosition(o.handle,true);
   objects.setCollisionDamageEnabled(o.handle,true);
   return {h:o.handle,model,position,effect:o.colDamageEffect};
  });
  console.log('WALL',JSON.stringify(wall));
  expect(wall).toMatchObject({model:'IMY_SHASH_WALL',effect:200});
  await page.waitForFunction(h=>(window as any).__game.scriptObjectViews().bodyOf(h)?.numColliders()>0,wall.h);
  const car=await page.evaluate(({wall,model})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const {x,y,z}=wall.position;
   const start={x:x-12,y,z:g.groundAt(x-12,-y,z+2)+1};
   return {id:m.vehicles.create(model,start,270),start};
  },{wall,model});
  console.log('CAR',JSON.stringify(car));
  await page.waitForFunction(id=>(window as any).__game.missionForProfiling().vehicles.entity(id)?.body.isEnabled(),car.id);
  await page.evaluate(id=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
   w.warpPedIntoCar(1,id);w.setVehicleHeading(id,270);w.setVehicleForwardSpeed(id,20);
  },car.id);
  const read=()=>page.evaluate(({wall,car})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,o=r.game.objects.at(wall.h),p=wall.position;
   return {p:r.world.vehiclePosition(car.id),health:o.health,broken:o.broken,visible:o.visible,last:o.lastWeaponDamage,
    query:r.world.hasObjectOfTypeBeenSmashed(p.x,p.y,p.z,30,wall.model)};
  },{wall,car});
  await expect.poll(async()=>(await read()).health,{timeout:8000}).toBe(0);
  const result=await read();
  console.log('RESULT',JSON.stringify(result));
  expect(result.last).toBe(model===601?50:-1);
  expect(result).toMatchObject({broken:model===601,visible:model!==601,query:model===601});
 });
}
