import {expect,type Page} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

/** Board two street recruits with only the front passenger referenced by the script before entry. */
export async function boardStreetRecruits(page:Page,options:{missionFirst?:boolean;waitForSweep?:boolean}={}){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const mission=options.missionFirst?await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  return m.peds.create(8,'FAM3',{x:p.x+5,y:-p.z,z:p.y}) as number;
 }):undefined;
 if(mission!==undefined)await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),mission);
 const offset=mission===undefined?0:1;
 const start=await page.evaluate(async({mission,offset})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const entry=g.carEntry(),crowd=g.pedestrians(),p=g.sim.player.position,stats=m.runtime.game.stats;
  const car=await g.fleet().spawnScriptCar(492,{x:p.x-3,y:p.y+.5,z:p.z-2.5},0);
  await entry.clips.load(car.animGroup);
  const spawn=async(model:string,seat:number,health:number)=>{
   const door=car.worldPoint(entry.seatDoorPoint(car,seat));
   const ped=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
    if(!crowd.spawnParkedDriver(model,{x:door.x,y:p.y,z:door.z},0,1,{health,armour:0},resolve))
     reject(new Error('Could not place '+model));
   });
   if(!ped)throw new Error(model+' failed to load');
   return ped;
  };
  const front=await spawn('FAM1',0,81),rear=await spawn('FAM2',1,67);
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  if(mission!==undefined){
   w.setGroupMember(group,mission);
   w.givePedScriptedTask(mission,{kind:'standStill',time:60000},0x05ba);
  }
  for(const ped of [front,rear]){
   if(crowd.groupControl('forward',{handle:ped.collider.handle,range:10})!=='joined')throw new Error('Recruitment failed');
  }
  // The front passenger already has a script reference. Nobody has asked for the rear passenger yet.
  const first=w.groupMember(group,offset);
  if(m.peds.entity(first)!==front||m.peds.handleOf(rear)!==undefined)throw new Error('Unexpected reference before boarding');
  entry.warpIn(car);entry.stepPassengers(1/60);
  return {first:first as number,ids:[front.id,rear.id],at:m.clockMs as number};
 },{mission,offset});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.carEntry().recruitedPassengers().length===2&&g.missionForProfiling().runtime.world.pedVehicle(1)!==undefined;
 },undefined,{timeout:10000});
 // Let the periodic street-reference sweep run before the next lookup.
 // Neither a seat transition nor a gap between script queries deletes the ped.
 if(options.waitForSweep)await page.waitForFunction(at=>
  (window as any).__game.missionForProfiling().clockMs>at+1500,start.at,{timeout:10000});
 const boarded=await page.evaluate(offset=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const vehicle=w.pedVehicle(1);
  return {vehicle:vehicle as number,model:w.vehicleModel(vehicle),size:w.groupSize(group).members,
   front:w.groupMember(group,offset) as number,rear:w.groupMember(group,offset+1) as number};
 },offset);
 expect(boarded.model).toBe(492);
 expect(boarded.size).toBe(2+offset);
 expect(boarded.front).toBe(start.first);
 expect(boarded.rear).toBeGreaterThan(1);
 expect(boarded.rear).not.toBe(boarded.front);
 const handles=[boarded.front,boarded.rear],vehicle=boarded.vehicle;
 return {mission,offset,start,boarded,handles,vehicle};
}
