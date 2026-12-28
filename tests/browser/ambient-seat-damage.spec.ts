import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('an ambient driver remembers a hit absorbed by armour before GET_DRIVER_OF_CAR',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,w=g.weapons(),car=g.scanVehicle,seat=g.scanDriver.body;
  const target=w.seatedPeds().find((t:any)=>t.kind==='traffic'&&t.car===car);
  if(!target)throw Error('Missing ambient driver');
  seat.armour=100;
  w.damageSeated(target,10,22,false,3,'ped');
  const unqueried=m.peds.handleOf(seat)===undefined;
  const vehicle=m.vehicles.handleFor(car,car.modelId),h=world.vehicleDriver(vehicle);
  const read=()=>({weapon:world.pedLastWeaponDamage(h),attacker:world.pedLastDamagedBy(h)?.ped??null,health:seat.health,armour:seat.armour});
  const first=read();
  w.damageSeated(target,0,24,false,3,'remote');
  const zero=read();
  w.damageSeated(target,10,31,false,3,'remote');
  const remote=read();
  return {unqueried,same:h>1&&m.peds.entity(h)===seat,first,zero,remote};
 });
 console.log(JSON.stringify(result));
 expect(result.unqueried).toBe(true);
 expect(result.same).toBe(true);
 expect(result.first.armour).toBeLessThan(100);
 expect(result.first.armour).toBeGreaterThan(0);
 expect(result.first).toMatchObject({weapon:22,attacker:1,health:100});
 expect(result.zero).toEqual(result.first);
 expect(result.remote).toMatchObject({weapon:31,attacker:1,health:100});
 expect(result.remote.armour).toBeLessThan(result.first.armour);
});

test('a patrol passenger keeps the shooter and weapon through a door exit without an SCM handle',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.paths&&g.police().defaultPoliceCar()===596&&g.pedestrians()?.catalog;
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),police=g.police(),crowd=g.pedestrians(),w=g.weapons();
  const x=2499,z=1680,y=g.groundAt(x,z,30),{random,canSpawn}=police;
  if(y===null)throw Error('Missing patrol ground');
  let car;
  try{
   // Include the zero-star partner and allow an in-view spawn.
   police.random=()=>.25;
   police.canSpawn=()=>true;
   car=await police.spawnPatrol({x,y,z},Math.PI/2);
  }finally{police.random=random;police.canSpawn=canSpawn;}
  if(!car)throw Error('Missing patrol car');
  m.world.setScriptVehicleFrozen(car,true);
  const unit=police.units.find((u:any)=>u.car===car),start=g.gameFrame();
  while(g.gameFrame()-start<19)await new Promise(requestAnimationFrame);
  const ref=crowd.playerPedScanner.references.find((r:any)=>r?.body?.car===car&&r.body.seat===0);
  const target=w.seatedPeds().find((t:any)=>t.kind==='police'&&t.car===car&&t.seat===1);
  if(!ref||!target)throw Error('Missing patrol partner');
  const read=()=>({unqueried:m.peds.handleOf(ref.body)===undefined,weapon:m.world.scriptPedLastWeaponDamage(ref.body),
   shooter:m.world.scriptPedLastDamagedBy(ref.body)?.player===true});
  const before=ref.body.health;
  w.damageSeated(target,10,22,false,3,'ped');
  const seat=read(),hurt=ref.body.health<before;
  police.law.setLevel(0);
  // Keep the recall task from taking the officer back into the vehicle.
  const list=police.crew.list;
  try{
   police.crew.list=()=>[];
   police.beginExit(unit,1);
   const startMs=g.gameTimeMs();
   while(!ref.body.officer&&g.gameTimeMs()-startMs<6000)await new Promise(requestAnimationFrame);
   return {hurt,seat,foot:read(),out:!!ref.body.officer&&crowd.hasPed(ref.body)&&!unit.seats[1]};
  }finally{police.crew.list=list;}
 });
 console.log(JSON.stringify(result));
 expect(result.hurt).toBe(true);
 expect(result.out).toBe(true);
 expect(result.seat).toEqual({unqueried:true,weapon:22,shooter:true});
 expect(result.foot).toEqual(result.seat);
});
