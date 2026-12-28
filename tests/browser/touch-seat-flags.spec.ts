import {expect,test,type Page} from '@playwright/test';
import {stageTraffic} from './ambientDriver';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true});

test('hidden script peds retain visibility and priority across both seat changes',async({page})=>{
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const args=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const car=m.vehicles.create(492,{x:p.x+10,y:-p.z,z:p.y+1},0);
  await m.vehicles.whenSettled(car);w.freezeVehiclePosition(car,true);
  const ped=m.peds.create(4,'MALE01',{x:p.x+6,y:-p.z,z:p.y});
  return {car,ped};
 });
 await page.waitForFunction(({ped})=>!!(window as any).__game.missionForProfiling().peds.entity(ped)?.view,args);
 await page.evaluate(({ped,car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedVisible(ped,false);w.setPedIsTargetPriority(ped,true);w.warpPedIntoCar(ped,car);
 },args);
 await page.waitForFunction(({ped})=>!!(window as any).__game.missionForProfiling().peds.entity(ped)?.rider,args);
 const seated=await page.evaluate(({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapons=g.weapons();
  const vehicle=m.vehicles.entity(car),rider=m.peds.entity(ped);
  const read=()=>weapons.automaticAimTargets(weapons.inventory.info(22)).filter((t:any)=>t.vehicleBody===vehicle.car.body.handle);
  const hidden=read().length;
  w.setPedVisible(ped,true);
  const shown=read();
  w.setPedVisible(ped,false);
  const p=g.sim.player.position;
  w.warpPedFromCarToCoord(ped,p.x+6,-p.z,p.y);
  return {same:rider.car===vehicle,hidden,shown:shown.length,priority:shown[0]?.targetPriority,slot:shown[0]?.pedSlot};
 },args);
 await page.waitForFunction(({ped})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(ped);
  return p?.view&&!p.collisionWait;
 },args);
 const foot=await page.evaluate(({ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapons=g.weapons();
  const p=m.peds.entity(ped);
  const read=()=>weapons.automaticAimTargets(weapons.inventory.info(22)).filter((t:any)=>t.handle===p.collider.handle);
  const hidden=read().length;
  w.setPedVisible(ped,true);
  const shown=read();
  return {hidden,shown:shown.length,priority:shown[0]?.targetPriority,slot:shown[0]?.pedSlot};
 },args);
 console.log({seated,foot});
 expect(seated).toEqual({same:true,hidden:0,shown:1,priority:true,slot:expect.any(Number)});
 expect(foot).toEqual({hidden:0,shown:1,priority:true,slot:seated.slot});
});

async function stagePatrol(page:Page){
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.police()?.paths);
 await page.evaluate(async()=>{
  const g=(window as any).__game,police=g.police(),{random,canSpawn}=police;
  const x=2499,z=1680,y=g.groundAt(x,z,30);
  try{
   police.random=()=>.25;police.canSpawn=()=>true;
   const car=await police.spawnPatrol({x,y,z},Math.PI/2);
   if(!car)throw Error('No Grove Street patrol');
   g.missionForProfiling().world.setScriptVehicleFrozen(car,true);
   g.scanVehicle=car;
  }finally{police.random=random;police.canSpawn=canSpawn;}
 });
}

for(const kind of ['motorcyclist','police'] as const)
test(`a borrowed ${kind==='police'?'patrol driver':kind} keeps one live lock candidate with the seat's targeting flags`,async({page})=>{
 test.setTimeout(90000);
 if(kind==='motorcyclist')await stageTraffic(page,461);
 else await stagePatrol(page);
 await page.waitForFunction(kind=>{
  const g=(window as any).__game,car=g.scanVehicle;
  const seats=g.weapons().seatedPeds(false,car.car.body.handle);
  return seats.length===(kind==='motorcyclist'?1:2)&&seats.every((s:any)=>s.head);
 },kind);
 const state=await page.evaluate(kind=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapons=g.weapons(),car=g.scanVehicle;
  const handle=m.vehicles.handleFor(car,car.modelId),body=car.car.body.handle;
  const candidates=()=>weapons.automaticAimTargets(weapons.inventory.info(22)).filter((t:any)=>t.vehicleBody===body);
  const initial=candidates().length;
  const id=w.vehicleDriver(handle);
  const partner=kind==='police'?w.pedInPassengerSeat(handle,0):undefined;
  if(partner!==undefined)w.setPedVisible(partner,false);
  w.setPedIsTargetPriority(id,true);
  const marked=candidates();
  w.setPedNeverTargeted(id,true);
  const blocked=candidates().length;
  w.setPedNeverTargeted(id,false);
  w.setPedVisible(id,false);
  const hidden=candidates().length;
  w.setPedVisible(id,true);
  w.setGroupMember(w.getPlayerGroup(),id);
  const seats=weapons.seatedPeds(false,body);
  return {initial,marked:marked.length,priority:marked[0]?.targetPriority,blocked,hidden,
   seats:seats.length,necks:seats.filter((s:any)=>s.neck).length,member:w.pedIsInGroup(id,w.getPlayerGroup()),
   crew:seats.find((s:any)=>s.seat===0)?.crew,faults:g.state().subsystemFaults};
 },kind);
 console.log(kind,state);
 const count=kind==='motorcyclist'?1:2;
 expect(state).toEqual({initial:count,marked:1,priority:true,blocked:0,hidden:0,seats:count,necks:count,member:true,crew:true,faults:[]});
});

test('a fatal driver shot trains once and the coasting patrol keeps only the living passenger target',async({page})=>{
 await stagePatrol(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,targets=g.weapons().seatedPeds(false,g.scanVehicle.car.body.handle);
  return targets.length===2&&targets.every((t:any)=>t.head);
 });
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),weapons=g.weapons(),car=g.scanVehicle;
  const body=car.car.body,stats=m.runtime.game.stats,world=m.runtime.world;
  const vehicle=m.vehicles.handleFor(car,car.modelId),driver=world.vehicleDriver(vehicle);
  const unit=g.police().units.find((u:any)=>u.car===car);
  const locks=()=>weapons.automaticAimTargets(weapons.inventory.info(22)).filter((t:any)=>t.vehicleBody===body.handle).length;
  const head=weapons.seatedPeds(false,body.handle).find((t:any)=>t.seat===0).head;
  const shoot=()=>{
   const contact=weapons.seatedHit({...head,y:head.y+1},{x:0,y:-1,z:0},2,body);
   return contact?weapons.damageSeated(contact.target,25,22):'miss';
  };
  stats.set(69,0);
  const initial=locks(),first=shoot(),skill=stats.get(69),again=shoot();
  return {initial,first,skill,again,after:stats.get(69),remaining:locks(),health:unit.seatHealth[0],
   coasting:!!unit.driverDying,same:driver>1&&world.vehicleDriver(vehicle)===driver};
 });
 console.log(result);
 expect(result).toMatchObject({initial:2,first:'killed',coasting:true,same:true,health:0,remaining:1,again:'miss'});
 expect(result.skill).toBeCloseTo(.8);expect(result.after).toBe(result.skill);
});
