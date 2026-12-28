import {expect,test} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const lookup of ['randomPedInBox','groupMember'] as const)
test(`${lookup} leaves the street recruit removable when the script resizes CJ's gang`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const protectedPed=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  return m.peds.create(8,'FAM2',{x:p.x+4,y:-p.z,z:p.y}) as number;
 });
 await page.waitForFunction(handle=>!!(window as any).__game.missionForProfiling().peds.entity(handle),protectedPed);
 const result=await page.evaluate(async({lookup,protectedPed})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const entry=g.carEntry(),crowd=g.pedestrians(),p=g.sim.player.position,stats=m.runtime.game.stats;
  const car=await g.fleet().spawnScriptCar(492,{x:p.x-3,y:p.y+.5,z:p.z-2.5},0);
  await entry.clips.load(car.animGroup);
  const door=car.worldPoint(entry.seatDoorPoint(car,0));
  const ped=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   if(!crowd.spawnParkedDriver('FAM1',{x:door.x,y:p.y,z:door.z},0,1,undefined,resolve))
    reject(new Error('Could not place a Families member'));
  });
  if(!ped)throw new Error('Families member failed to load');
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  const recruit=()=>crowd.groupControl('forward',{handle:ped.collider.handle,range:10});
  const counts=()=>({size:w.groupSize(group).members,followers:w.pedFollowerCount(1),script:m.playerGroup.countFollowers(),
   street:crowd.streetGroupMembers().length,seated:entry.recruitedPassengers().length});
  const at=ped.actor.player.position;
  // Both queries give the script a reference to a population ped. GET_GROUP_MEMBER
  // needs an initial recruitment, so check the same reference after disbanding.
  if(lookup==='groupMember'&&recruit()!=='joined')throw new Error('Initial recruitment failed');
  const handle=lookup==='groupMember'?w.groupMember(group,0):w.randomPedInBox(at.x,-at.z,at.y+1,.01,.01,.01);
  if(m.peds.entity(handle)!==ped||ped.mission)throw new Error('Expected a reference to the street recruit');
  if(lookup==='groupMember')crowd.disbandGroup();
  const before=counts(),joined=recruit(),walking=counts(),member=w.pedIsInGroup(handle,group);
  w.removePedFromGroup(handle);
  const removed=counts(),stillMember=w.pedIsInGroup(handle,group),rejoined=recruit();
  // A real mission follower keeps his place. The other slot belongs to
  // the recruit whether he is on the street or sitting in the Greenwood.
  w.setGroupMember(group,protectedPed);
  entry.warpIn(car);entry.stepPassengers(1/60);
  const boarded=counts();
  w.setScriptLimitToGangSize(2);
  const capped=counts();
  w.makeRoomInPlayerGangForMissionPeds(0);
  const kept=counts();
  if(lookup==='groupMember')w.setScriptLimitToGangSize(1);
  else w.makeRoomInPlayerGangForMissionPeds(1);
  return {before,joined,walking,member,removed,stillMember,rejoined,boarded,capped,kept,released:counts(),
   protectedMember:w.pedIsInGroup(protectedPed,group),passengers:entry.snapshot().passengers.length};
 },{lookup,protectedPed});
 const empty={size:0,followers:0,script:0,street:0,seated:0},pair={size:2,followers:2,script:1,street:0,seated:1};
 expect(result).toEqual({
  before:empty,joined:'joined',walking:{size:1,followers:1,script:0,street:1,seated:0},member:true,
  removed:empty,stillMember:false,rejoined:'joined',boarded:pair,capped:pair,kept:pair,
  released:{size:1,followers:1,script:1,street:0,seated:0},protectedMember:true,passengers:1,
 });
 expect(errors).toEqual([]);
});
