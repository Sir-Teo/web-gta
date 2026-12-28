import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a scripted ped ducks for a passing pistol round and returns to standing',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,q=g.sim.player.position;
  g.turnPlayer(Math.PI);
  w.givePedWeapon(1,22,34);w.setPedCurrentWeapon(1,22);
  return m.peds.create(4,'MALE01',{x:q.x+1.25,y:-q.z+8,z:-100});
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return p?.alpha>240&&p.view.hasHitSpheres&&!p.collisionWait&&g.weapons().ready&&g.sim.player.grounded;
 },handle);
 const shot=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(h),gun=g.weapons();
  // DRUGS1 at 917842 gives the near miss its own response. An audible shot alone has none here.
  const dm=m.runtime.game.decisionMakers.load(0,false);
  const path='/src/assets/scm.ts',{decodeScmInstruction}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {offset,end}=decodeScmInstruction(bytes,917842),space=new Uint8Array(end-offset+2);
  space.set(bytes.subarray(offset,end));space.set([0x4e,0],end-offset);
  const {thread}=m.runtime.start(0,[],{space,mission:true});
  thread.usesMissionCleanup=false;thread.locals.setInt32(36*4,dm,true);
  thread.run(g.gameTimeMs(),100,1);
  w.setPedDecisionMaker(h,dm);
  const q=g.sim.player.position,origin=gun.muzzle?.(false)??{...q,y:q.y+1.3},target=p.actor.player.position;
  const standing=p.order?.isDefault&&!w.pedIsDucking(h),health=p.health,at=g.gameTimeMs();
  const fired=gun.fire({origin,direction:{x:target.x-1.25-origin.x,y:0,z:target.z-origin.z}});
  return {standing,health,at,fired,event:p.highestEvent?.type};
 },handle);
 expect(shot).toMatchObject({standing:true,fired:true,event:49});
 const after=async(ms:number)=>{
  await page.waitForFunction(time=>(window as any).__game.gameTimeMs()>=time,shot.at+ms);
  return page.evaluate(h=>{
   const m=(window as any).__game.missionForProfiling();
   return {ducking:m.runtime.world.pedIsDucking(h),health:m.peds.entity(h).health};
  },handle);
 };
 expect(await after(1500)).toEqual({ducking:true,health:shot.health});
 expect(await after(5300)).toEqual({ducking:false,health:shot.health});
});
