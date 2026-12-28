import {expect,test} from '@playwright/test';
import {boardStreetRecruits} from './seatedGroup';

for(const lethal of [false,true])
test(lethal?'a fatal shot releases only the fallen street recruit’s group slot':
 'a seated recruit retains script proofs, armour and live bullet wounds through exit',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {start,boarded,vehicle}=await boardStreetRecruits(page);
 const {front,rear}=boarded;
 await page.waitForFunction(vehicle=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(vehicle);
  return v.canStepOut()&&g.weapons().fx?.effects&&g.occupants().headOf(`passenger:${v.car.body.handle}:1`);
 },vehicle,{timeout:30000});
 const impacts=await page.evaluate(async({front,rear,vehicle,lethal})=>{
  const dep='/tests/fixtures/native-render-dependencies.ts',probe='/tests/fixtures/fireNpcMountedAt.ts';
  const {RAPIER}=await import(/* @vite-ignore */ dep),{fireMountedAt}=await import(/* @vite-ignore */ probe);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const weapons=g.weapons(),car=m.vehicles.entity(vehicle),before=car.health;
  // Choose a clear line to the drawn front passenger, then use the normal mounted gun.
  const target=weapons.seatedPeds().find((t:any)=>t.car===car&&t.kind==='passenger'&&t.seat===1);
  const head=target.head,axes=[{x:1,y:0,z:0},{x:-1,y:0,z:0},{x:0,y:0,z:1},{x:0,y:0,z:-1}];
  const ray=axes.map(direction=>({direction,source:{x:head.x-direction.x*6,y:head.y+.1,z:head.z-direction.z*6}}))
   .find(({source,direction})=>{
    const hit=weapons.npcBulletLine(source,direction,20,g.sim.playerBody);
    return g.pedestrians().seatedShot(source,direction,20,{handle:-9999},hit?.collider.parent(),
     {distance:hit?.timeOfImpact??20,tyre:false})?.victim===target.rider;
   });
  if(!ray)throw new Error('No incoming line to the front passenger');
  const shoot=(playerDriver:boolean)=>{
   if(!fireMountedAt(g,ray.source,ray.direction,RAPIER,playerDriver,playerDriver))throw new Error('Mounted gun did not fire');
   return {health:w.pedHealth(front),armour:w.pedArmour(front),weapon:w.pedLastWeaponDamage(front),
    source:w.pedLastDamagedBy(front)??null,event:w.getCharHighestPriorityEvent(front)};
  };
  const prove=(bullet:boolean)=>w.setPedProofs(front,{bullet,fire:true,explosion:true,collision:false,melee:false});
  w.setPedHealth(front,lethal?1:1000);
  w.setPedSuffersCriticalHits(front,false);
  let blocked,restored;
  if(!lethal){
   w.addArmourToPed(front,30);
   prove(true);
   blocked=shoot(true);
   prove(false);
  }
  const hit=shoot(!lethal);
  if(!lethal){
   // A hit replaces the retained damage record. The script must still
   // address that same passenger and be able to restore his protection.
   w.addArmourToPed(front,23);
   prove(true);
   restored=shoot(false);
  }
  return {blocked,hit,restored,carDamage:before-car.health,dead:w.pedIsDeadForScript(front),
   members:w.groupSize(group).members,slots:[w.groupMember(group,0),w.groupMember(group,1)],
   rearHealth:w.pedHealth(rear),rearCar:w.pedVehicle(rear),rearWeapon:w.pedLastWeaponDamage(rear),exists:w.pedExists(front)};
 },{front,rear,vehicle,lethal});
 expect(impacts).toMatchObject({carDamage:0,dead:lethal,members:lethal?1:2,slots:[lethal?-1:front,rear],
  rearHealth:67,rearCar:vehicle,rearWeapon:-1,exists:true});
 expect(impacts.hit).toMatchObject({event:9,weapon:38,source:lethal?null:{ped:1}});
 if(lethal){
  expect(impacts.hit.health).toBe(0);
  // The parked Greenwood allows the body to fall out. Its script handle
  // survives until deletion, leaving the rear passenger untouched.
  await page.waitForFunction(({front,id})=>(window as any).__game.missionForProfiling().peds.entity(front)?.id===id,
   {front,id:start.ids[0]},{timeout:10000});
  const cleanup=await page.evaluate(({front,rear,vehicle})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const dead=w.pedIsDeadForScript(front),inGroup=w.pedIsInGroup(front,w.getPlayerGroup());
   w.deletePed(front);
   return {dead,inGroup,exists:w.pedExists(front),retained:m.referencedStreetPeds.has(front),
    members:w.groupSize(w.getPlayerGroup()).members,seats:[0,1].map(i=>w.pedInPassengerSeat(vehicle,i)),
    rearHealth:w.pedHealth(rear)};
  },{front,rear,vehicle});
  expect(cleanup).toEqual({dead:true,inGroup:false,exists:false,retained:false,members:1,seats:[-1,rear],rearHealth:67});
 }else{
  expect(impacts.blocked).toEqual({health:1000,armour:30,event:0,weapon:-1,source:null});
  expect(impacts.hit.armour).toBe(0);
  expect(impacts.hit.health).toBeGreaterThan(0);
  expect(impacts.hit.health).toBeLessThan(1000);
  // The blocked NPC shot must not replace the earlier player's damage record.
  expect(impacts.restored).toEqual({...impacts.hit,armour:23});
  // The event only lasts through the next script update. The damage record persists.
  await page.waitForFunction(front=>(window as any).__game.missionForProfiling().runtime.world.getCharHighestPriorityEvent(front)===0,
   front,{timeout:5000});
  await page.keyboard.press('KeyF');
  await page.waitForFunction(({front,id})=>(window as any).__game.missionForProfiling().peds.entity(front)?.id===id,
   {front,id:start.ids[0]},{timeout:15000});
  const walking=await page.evaluate(front=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,ped=m.peds.entity(front);
   const damage=()=>({weapon:w.pedLastWeaponDamage(front),source:w.pedLastDamagedBy(front)??null});
   const retained=damage();
   w.clearPedLastWeaponDamage(front);
   const clearedWeapon=damage();
   w.clearPedLastDamageEntity(front);
   return {health:w.pedHealth(front),armour:w.pedArmour(front),proofs:ped.proofs,noCriticalHits:ped.noCriticalHits,
    retained,clearedWeapon,clearedBoth:damage(),
    member:w.groupMember(w.getPlayerGroup(),0),onFoot:w.pedVehicle(front)===undefined};
  },front);
  expect(walking).toEqual({health:impacts.hit.health,armour:23,
   retained:{weapon:38,source:{ped:1}},clearedWeapon:{weapon:-1,source:{ped:1}},clearedBoth:{weapon:-1,source:null},
   proofs:{bullet:true,fire:true,explosion:true,collision:false,melee:false},noCriticalHits:true,member:front,onFoot:true});
 }
 expect(errors).toEqual([]);
});
