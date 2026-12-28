import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('one sighting assigns two seated allies to different members of the enemy group',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded&&
  (window as any).__game.missionForProfiling()?.snapshot()?.started,undefined,{timeout:60000});
 await endStoryMission(page);
 const stage=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  g.pedestrians().limits=()=>({civilians:0,total:0});
  g.pedestrians().removeAllRandomPeds();
  const at={x:p.x+3,y:-p.z+8,z:p.y};
  const car=m.vehicles.create(400,at,0);
  return {at,car,front:m.peds.createInCar(8,'MALE01',car,0),rear:m.peds.createInCar(8,'MALE01',car,1)};
 });
 await page.waitForFunction(({front,rear})=>{
  const p=(window as any).__game.missionForProfiling().peds;
  return p.entity(front)?.rider&&p.entity(rear)?.rider;
 },stage,{timeout:30000});
 const enemies=await page.evaluate(({at,car,front,rear})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,dm=m.runtime.game.decisionMakers;
  const group=w.getPlayerGroup(0),decision=dm.load(0,false,true);
  w.clearGroupDecisionMakerEventResponse(decision,36);
  w.addGroupDecisionMakerEventResponse(decision,36,1516,{respect:0,hate:100,like:0,dislike:0},true,false);
  w.setGroupDecisionMaker(group,decision);
  w.warpPedIntoCar(1,car);
  w.freezeVehiclePosition(car,true);
  for(const h of [front,rear]){
   w.givePedScriptedTask(h,{kind:'togglePedThreatScanner',onFoot:false,inCar:false,duringScriptTask:false},0x688);
   w.setGroupMember(group,h);
   w.givePedWeapon(h,32,30000);
  }
  // Only the front passenger hates MISSION1. The distant follower is MISSION2.
  w.setPedRelationship(front,4,24);
  return {leader:m.peds.create(24,'MALE01',{...at,y:at.y+12}),follower:m.peds.create(25,'MALE01',{...at,x:at.x-36})};
 },stage);
 await page.waitForFunction(({leader,follower})=>{
  const p=(window as any).__game.missionForProfiling().peds;
  return !!p.entity(leader)&&!!p.entity(follower);
 },enemies,{timeout:30000});
 const actors={...stage,...enemies};
 const setup=await page.evaluate(({front,rear,leader,follower})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,ours=w.getPlayerGroup(0),theirs=w.createGroup(0);
  w.setGroupLeader(theirs,leader);
  w.setGroupMember(theirs,follower);
  for(const h of [leader,follower]){
   w.freezePedPosition(h,true);
   w.setPedProofs(h,{bullet:true,fire:true,explosion:true,collision:true,melee:true});
  }
  return {allies:[w.groupMember(ours,0),w.groupMember(ours,1)],enemies:[w.groupMember(theirs,7),w.groupMember(theirs,0)],
   ranges:[front,rear].map(h=>m.peds.entity(h).ranges.sense),start:(window as any).__game.gameTimeMs()};
 },actors);
 expect(setup.allies).toEqual([stage.front,stage.rear]);
 expect(setup.enemies).toEqual([enemies.leader,enemies.follower]);
 expect(setup.ranges).toEqual([30,30]);
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()-start>=750,setup.start);
 const idle=await page.evaluate(({front,rear})=>{
  const m=(window as any).__game.missionForProfiling();
  const idle=[front,rear].every(h=>!m.peds.entity(h).driveBy);
  m.runtime.world.givePedScriptedTask(front,{kind:'togglePedThreatScanner',onFoot:false,inCar:true,duringScriptTask:false},0x688);
  return idle;
 },stage);
 expect(idle).toBe(true);
 await page.waitForFunction(({front,rear})=>{
  const p=(window as any).__game.missionForProfiling().peds;
  return !!p.entity(front).driveBy&&!!p.entity(rear).driveBy;
 },stage,{timeout:20000});
 const orders=await page.evaluate(({car,front,rear,leader,follower})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,vehicle=m.vehicles.entity(car);
  return [front,rear].map(h=>{
   const r=m.peds.entity(h),origin=vehicle.worldPoint(vehicle.seatPose(r.seat).local);
   const distance=(handle:number)=>{
    const p=w.pedPosition(handle);
    return Math.hypot(p.x-origin.x,p.y+origin.z,p.z-origin.y);
   };
   return {leader:distance(leader),follower:distance(follower),target:r.driveBy?.target.handle,range:r.threat?.range};
  });
 },actors);
 for(const seat of orders){
  expect(seat.leader).toBeLessThan(30);
  expect(seat.follower).toBeGreaterThan(30);
  expect(seat.follower).toBeLessThan(60);
 }
 // Android 0x60bd04 pairs whole groups. The nearer front seat takes the leader.
 expect(orders[0].leader).toBeLessThan(orders[1].leader);
 expect(orders).toMatchObject([{target:enemies.leader,range:60},{target:enemies.follower,range:60}]);
 expect(errors).toEqual([]);
});
