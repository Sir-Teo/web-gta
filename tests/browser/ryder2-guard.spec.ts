import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function stageMule(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const p=w.pedPosition(1),at={x:p.x+12,y:p.y,z:p.z+16},van=m.vehicles.create(414,at,0);
  await m.vehicles.whenSettled(van);
  w.freezeVehiclePosition(van,true);
  r.game.specialCharacters.load(1,'RYDER2');
  const ryder=m.peds.create(4,290,{...p,x:p.x+3});
  r.globals.setInt32(528,ryder,true);
  return {van,ryder};
 });
 await page.waitForFunction(({ryder})=>!!(window as any).__game.missionForProfiling().peds.entity(ryder),ids);
 // Use the script's attachment, scale, proofs and initial health. Stop
 // before it sequences the conversation with CJ.
 const h=await page.evaluate(({van})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const base=809308,space=r.scriptArchive.slice(base,851584);
  space.set([0x4e,0],828257-base);
  const t=r.start(828095-base,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(95*4,van,true);
  if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Missing cargo bay setup');
  return t.locals.getInt32(94*4,true);
 },ids);
 await page.waitForFunction(h=>(window as any).__game.scriptObjectViews().bodyOf(h)?.numColliders()>0,h);
 return {...ids,h};
}

test('RYDER2 rounds in the cargo bay register once on Ryder without pushing the Mule',async({page})=>{
 test.setTimeout(90000);
 const ids=await stageMule(page),{h}=ids;
 const result=await page.evaluate(({h,ryder,van})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const obj=r.game.objects.at(h),b=g.scriptObjectViews().bodyOf(h),c=b.collider(0);
  g.sim.refreshCollisionQueries();
  const p=c.translation(),from={...p,z:p.z+6},direction={x:0,y:0,z:-1};
  const crowd=g.pedestrians(),hit=crowd.bulletLine(from,direction,8,{isShootThrough:crowd.isShootThrough});
  // Keep the original branch destinations for the GET_OBJECT_HEALTH
  // comparison and the one-time 17-point loss at 833954..834161.
  const run=()=>{
   const base=809308,space=r.scriptArchive.slice(base,851584);
   space.set([0x4e,0],834169-base);
   const t=r.start(833895-base,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Missing damage check');
   return w.pedHealth(ryder);
  };
  const enabled=c.isEnabled(),before=w.pedHealth(ryder),hp=obj.health;
  const direct=!!hit&&hit.collider.parent()?.handle===b.handle;
  const aim=g.weapons().automaticAimTargets().some((v:any)=>v.handle===c.handle);
  if(direct){
   const at={...from,z:from.z-hit.timeOfImpact};
   g.weapons().prepareNpcBulletImpact(hit,at,31,direction)?.(false);
  }
  return {enabled,model:obj.model,scale:obj.scale,groups:c.solverGroups(),aim,direct,
    hp,after:obj.health,before,first:run(),again:run(),faults:g.state().subsystemFaults};
 },{...ids,h});
 expect(result).toMatchObject({enabled:true,model:'NF_PED_COLL',scale:.5,groups:0,aim:false,direct:true,
  hp:1000,after:995,before:350,first:333,again:333,faults:[]});
 // OBJECT.DAT gives this model camera mode 1. The follow camera
 // should pass through it once CJ is driving, even at rest.
 const camera=await page.evaluate(async({h,van})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),sim=g.sim;
  const volume=g.scriptObjectViews().bodyOf(h),vehicle=m.vehicles.entity(van).body;
  const foot=sim.cameraCollisionFilter().body(volume);
  m.runtime.world.warpPedIntoCar(1,van);
  await new Promise(requestAnimationFrame);
  const driver=sim.cameraCollisionFilter().body(volume);
  const p=volume.collider(0).translation(),origin={...p,z:vehicle.translation().z};
  const distance=sim.cameraDistance(origin,{x:0,y:0,z:1},8);
  return {foot,driver,distance};
 },{h,van:ids.van});
 expect(camera).toEqual({foot:false,driver:true,distance:8});
 // The attached volume must not support the vehicle in mid-air.
 const contact=await page.evaluate(async({van})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(van),body=car.body;
  const top=body.translation().y,start=g.gameTimeMs();
  m.runtime.world.freezeVehiclePosition(van,false);
  let wheels=0;
  while(g.gameTimeMs()-start<450){
   await new Promise(requestAnimationFrame);
   wheels=Math.max(wheels,car.wheelsOnGround);
  }
  return {wheels,drop:top-body.translation().y,faults:g.state().subsystemFaults};
 },ids);
 expect(contact).toMatchObject({wheels:0,faults:[]});
 expect(contact.drop).toBeGreaterThan(1);
});


test('Ryder holds the next crate at his animated hand and throws it out of the moving cargo bay',async({page})=>{
 test.setTimeout(90000);
 const {van,ryder}=await stageMule(page);
 await page.waitForFunction(ryder=>{
  const g=(window as any).__game,rider=g.missionForProfiling().peds.entity(ryder);
  const key=`script:${rider.car.car.body.handle}:on:${rider.attachmentId}`;
  return !!g.occupants().bonePoseOf(key,24);
 },ryder);
 const box=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  // The original pickup after VAN_PICKUP_S sets the hand, offset,
  // orientation flags, collision and box count.
  const base=809308,space=r.scriptArchive.slice(base,851584);
  space.set([0x4e,0],835378-base);
  const t=r.start(835278-base,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(304*4,4,true);
  if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Missing pickup');
  if(t.locals.getInt32(304*4,true)!==3)throw Error('Wrong remaining cargo');
  return t.locals.getInt32(281*4,true);
 });
 await page.waitForFunction(box=>!!(window as any).__game.scriptObjectViews().groupFor(box),box);
 const trace=await page.evaluate(async({ryder,van,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const obj=r.game.objects.at(box),rider=m.peds.entity(ryder);
  const key=`script:${rider.car.car.body.handle}:on:${rider.attachmentId}`;
  const sample=()=>{
   const hand=g.occupants().bonePoseOf(key,24).matrix.elements;
   const group=g.scriptObjectViews().groupFor(box);
   const p=group.getWorldPosition(group.position.clone());
   const target=[hand[12],hand[13],hand[14]];
   for(const [i,offset] of [-.096,.246,.142].entries()){
    const col=hand.slice(i*4,i*4+3),scale=offset/Math.hypot(...col);
    for(let j=0;j<3;j++)target[j]+=col[j]*scale;
   }
   return {gap:Math.hypot(p.x-target[0],p.y-target[1],p.z-target[2]),x:p.x,held:obj.heldBy?.ped};
  };
  const initial=sample(),start=g.gameTimeMs(),at=w.vehiclePosition(van);
  w.setVehicleCoordinates(van,at.x+4,at.y,at.z);
  while(g.gameTimeMs()<start+300)await new Promise(requestAnimationFrame);
  const moved=sample();
  const vanAt=w.vehiclePosition(van);
  const jeep=m.vehicles.create(470,{...vanAt,y:vanAt.y-9},0);
  await m.vehicles.whenSettled(jeep);
  w.freezeVehiclePosition(jeep,true);
  // Play VAN_THROW, then run the original marker check and its GOSUB
  // on either side of the 0.292 threshold. Keep all branch destinations.
  const base=809308,space=r.scriptArchive.slice(base,851584);
  space.set([0x4e,0],834384-base);
  space.set([0x4e,0],836250-base);
  space.set([0x4e,0],836345-base);
  space.set([0x4e,0],836722-base);
  const run=(ip:number)=>{
   const t=r.start(ip-base,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   for(const [i,value] of [[95,van],[281,box],[127,6],[279,4]])t.locals.setInt32(4*i,value,true);
   if(t.run(g.gameTimeMs(),200,1)!=='terminated')throw Error('Missing throw at '+ip);
   return t;
  };
  await m.world.loadScriptAnimationBlock('RYDER');
  // The pursuit loop turns Ryder 180 degrees from the Mule's
  // heading. The initial attachment alone allows a full swivel.
  run(834342);
  run(836212);
  const waitUntil=async(fraction:number)=>{
   const until=g.gameTimeMs()+4000;
   while((w.pedAnimProgress(ryder,'VAN_THROW')??-1)<fraction){
    if(g.gameTimeMs()>until)throw Error('No VAN_THROW progress');
    await new Promise(requestAnimationFrame);
   }
   return sample();
  };
  const early=await waitUntil(.1);
  run(836264);
  if(!obj.heldBy)throw Error('Released before the marker');
  const throwing=await waitUntil(.293);
  const from={...obj.position},blocked=w.isObjectIntersectingWorld(box),mass=obj.mass,t=run(836264);
  const v=r.game.objects.getVelocity(box),forward=w.vehicleMatrix(van).forward;
  const release={held:!!obj.heldBy,collision:obj.usesCollision,static:obj.isStatic,blocked,mass,up:v.z,
   behind:(vanAt.x-from.x)*forward.x+(vanAt.y-from.y)*forward.y,
   remaining:t.locals.getInt32(127*4,true),slot:t.locals.getInt32(282*4,true),
   speed:v.x*forward.x+v.y*forward.y,shift:Math.hypot(obj.position.x-from.x,obj.position.y-from.y,obj.position.z-from.z)};
  // The first pursuer at 96@ is behind the stationary Mule. Leave the
  // crate entirely to the simulation. The original contact check must
  // remove it and make a type 11 explosion at its last position.
  const begin=g.gameTimeMs();
  let last={...from};
  do{
   if(g.gameTimeMs()-begin>1500)throw Error('Missed jeep '+JSON.stringify({from,last,jeep:w.vehiclePosition(jeep),vanAt}));
   last={...obj.position};
   const hit=r.start(836623-base,[],{space,mission:true}).thread;
   hit.usesMissionCleanup=false;
   hit.locals.setInt32(96*4,jeep,true);
   hit.locals.setInt32(282*4,box,true);
   if(hit.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Missing contact check');
   if(!r.game.objects.exists(box))break;
   await new Promise(requestAnimationFrame);
  }while(true);
  const extent=(d:number)=>({x:last.x+d,y:last.y+d,z:last.z+d});
  const impact={travel:from.y-last.y,elapsed:g.gameTimeMs()-begin,blast:w.explosionInArea(11,extent(-.15),extent(.15))};
  return {initial,moved,early,throwing,release,impact};
 },{ryder,van,box});
 console.log('Cargo bay',JSON.stringify(trace));
 expect(trace.release).toMatchObject({held:false,collision:true,static:false,remaining:5,slot:box});
 expect(trace.release.mass).toBe(10);
 // The stationary cargo bay overlaps CM_BOX at the marker. DropEntity
 // zeroes its speed before the script restores its pose and adds -10.
 expect(trace.release.blocked).toBe(true);
 expect(trace.release.speed).toBeCloseTo(-10);
 expect(trace.release.up).toBeCloseTo(0);
 expect(trace.release.behind).toBeGreaterThan(3);
 expect(trace.release.shift).toBeLessThan(.002);
 expect(trace.impact.travel).toBeGreaterThan(1);
 expect(trace.impact.blast).toBe(true);
 expect(trace.initial.held).toBe(ryder);
 expect(trace.initial.gap).toBeLessThan(.002);
 expect(trace.moved.gap).toBeLessThan(.002);
 expect(trace.early.gap).toBeLessThan(.002);
 expect(trace.throwing.gap).toBeLessThan(.002);
 expect(trace.moved.x-trace.initial.x).toBeCloseTo(4,1);
});
