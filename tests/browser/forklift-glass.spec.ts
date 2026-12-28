import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a forklift with still forks and a Greenwood break solid script windows on chassis impact',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const fixture=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1),objects=m.runtime.game.objects;
  const at={x:p.x+10,y:p.y+2,z:p.z+8};
  g.sim.world.createCollider(g.RAPIER.ColliderDesc.cuboid(18,.25,18).setTranslation(at.x,at.z-.25,-at.y));
  // Both BD_WINDOW and the cargo have effect 0. Only the window belongs in the forklift chassis pass.
  const cargo=objects.create('KMB_CONTAINER_RED',{...at,x:at.x+11,z:at.z+2},{external:false,missionCleanup:false}).handle;
  return [492,530].map((model,i)=>{
   const x=at.x-3+i*6;
   const car=m.vehicles.create(model,{...at,x,y:at.y-5},0);
   const pane=objects.create('BD_WINDOW',{x,y:at.y,z:at.z+1.1},{external:false,missionCleanup:false}).handle;
   return {model,car,pane,cargo};
  });
 });
 await page.waitForFunction(rows=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return rows.every(({car,pane,cargo})=>{
   const v=m.vehicles.entity(car),u=v?.body.linvel();
   return v?.wheelsOnGround>=3&&Math.hypot(u.x,u.y,u.z)<.2&&v.propFor&&g.scriptObjectViews().bodyOf(cargo)?.numColliders()&&g.scriptObjectViews().bodyOf(pane)?.collider(0).isEnabled();
  });
 },fixture,{timeout:30000});
 const start=await page.evaluate(rows=>{
  const g=(window as any).__game,m=g.missionForProfiling(),views=g.scriptObjectViews();
  const info=rows.map(({car,pane,cargo})=>{
   const v=m.vehicles.entity(car),o=m.runtime.game.objects.at(pane),c=views.bodyOf(pane).collider(0);
   const prop=v.propFor(c),box=views.bodyOf(cargo).collider(0),cargoProp=v.propFor(box);
   m.runtime.world.setVehicleForwardSpeed(car,18);
   return {real:v.modelId,scriptOwner:views.objectForCollider(c.handle),cargoProp:!!cargoProp,cargoGlass:!!cargoProp?.hitGlass,
    glass:typeof prop?.hitGlass==='function',isStatic:o.isStatic,solid:o.visible&&o.usesCollision&&c.isEnabled(),
    forward:-v.body.linvel().z};
  });
  return {at:g.gameTimeMs(),info};
 },fixture);
 console.log('START',JSON.stringify(start));
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()-at>650,start.at);
 const result=await page.evaluate(rows=>{
  const g=(window as any).__game,m=g.missionForProfiling(),views=g.scriptObjectViews();
  return rows.map(({model,car,pane})=>{
   const v=m.vehicles.entity(car),o=m.runtime.game.objects.at(pane),c=views.bodyOf(pane).collider(0);
   return {model,visible:o.visible,collider:c.isEnabled(),solid:o.usesCollision,damaged:m.runtime.world.objectHasBeenDamaged(pane),isStatic:o.isStatic,
    distance:v.body.translation().z-c.translation().z,smashed:v.propsSmashed};
  });
 },fixture);
 console.log('RESULT',JSON.stringify(result));
 expect(errors).toEqual([]);
 for(const [i,r] of result.entries()){
  const {pane,model}=fixture[i];
  expect(start.info[i]).toMatchObject({real:model,scriptOwner:pane,isStatic:true,solid:true,cargoProp:model===492,cargoGlass:false});
  expect(start.info[i].forward).toBeGreaterThan(15);
  expect.soft(start.info[i].glass).toBe(true);
  expect.soft(r).toMatchObject({visible:false,solid:false,collider:false,damaged:true,isStatic:true,smashed:1});
  expect.soft(r.distance).toBeLessThan(0);
 }
});
