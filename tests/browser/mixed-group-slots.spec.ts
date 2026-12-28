import {expect,test,type Page} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function stage(page:Page,count:number){
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const mission=await page.evaluate(count=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return Array.from({length:count},(_,i)=>m.peds.create(8,'FAM3',{x:p.x-7+2*i,y:p.y+5,z:-100}) as number);
 },count);
 await page.waitForFunction(ids=>ids.every(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.actor),mission);
 return page.evaluate(async mission=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const crowd=g.pedestrians(),p=g.sim.player.position,stats=m.runtime.game.stats;
  stats.set(64,1000);stats.set(68,1000);stats.set(181,0);
  const spawn=async(model:string,dx:number)=>{
   const ped=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
    if(!crowd.spawnParkedDriver(model,{x:p.x+dx,y:p.y,z:p.z},0,1,undefined,resolve))
     reject(new Error('Could not place '+model));
   });
   if(!ped)throw new Error(model+' failed to load');
   const at=ped.actor.player.position;
   const handle=w.randomPedInBox(at.x,-at.z,at.y+1,.01,.01,.01) as number;
   if(m.peds.entity(handle)!==ped||ped.mission)throw new Error('Expected a non-owning street reference');
   return handle;
  };
  // Recruit in reverse population order to distinguish membership slots from the street list.
  const later=await spawn('FAM1',-3),first=await spawn('FAM2',3);
  g.join=(h:number)=>crowd.groupControl('forward',{handle:m.peds.entity(h).collider.handle,range:10});
  g.readGroup=()=>({
   slots:Array.from({length:8},(_,i)=>w.groupMember(group,i)),
   size:w.groupSize(group).members,followers:w.pedFollowerCount(1),protected:m.playerGroup.countFollowers(),
   street:[first,later].map(h=>w.pedIsInGroup(h,group)),
   owned:[first,later].map(h=>!!m.peds.entity(h).mission),
  });
  return {mission,group,first,later};
 },mission);
}

test('street references can rejoin at the first vacancy without becoming mission followers',async({page})=>{
 const ids=await stage(page,3),{mission:[a,b,c],first,later}=ids;
 const result=await page.evaluate(({mission:[a,b,c],group,first,later})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  // All in one tick. Mission slots are already occupied before the next movement update.
  const joins=[g.join(first)];
  w.setGroupMember(group,a);
  joins.push(g.join(later),g.join(b));
  const mixed=g.readGroup();
  w.setGroupMember(group,first);
  const repeated=g.readGroup();
  w.removePedFromGroup(first);
  const vacant=g.readGroup();
  w.setGroupMember(group,c);
  w.removePedFromGroup(a);
  w.setGroupMember(group,first);
  return {joins,mixed,repeated,vacant,rejoined:g.readGroup()};
 },ids);
 const mixed={slots:[first,a,later,b,-1,-1,-1,1],size:4,followers:4,protected:2,street:[true,true],owned:[false,false]};
 expect(result.joins).toEqual(['joined','joined','joined']);
 expect(result.mixed).toEqual(mixed);
 expect(result.repeated).toEqual(mixed);
 expect(result.vacant).toEqual({...mixed,slots:[-1,a,later,b,-1,-1,-1,1],size:3,followers:3,street:[false,true]});
 expect(result.rejoined).toEqual({...mixed,slots:[c,first,later,b,-1,-1,-1,1]});
 await page.waitForFunction(h=>{
  const ped=(window as any).__game.missionForProfiling().peds.entity(h);
  return ped.follow&&ped.followSlot===0;
 },c,{timeout:10000});
 expect(await page.evaluate(()=>(window as any).__game.readGroup())).toEqual(result.rejoined);
 // The old mission follower still has a walking task until the next movement
 // update. Its membership slot is already free to a script in this tick.
 const reassigned=await page.evaluate(({group,first,c})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.removePedFromGroup(c);
  w.removePedFromGroup(first);
  w.setGroupMember(group,first);
  w.setGroupMember(group,c);
  return g.readGroup();
 },{group:ids.group,first,c});
 expect(reassigned).toEqual({...mixed,slots:[first,c,later,b,-1,-1,-1,1]});
 expect(await page.evaluate(()=>{
  const g=(window as any).__game;
  g.pedestrians().disbandGroup();
  return g.readGroup();
 })).toEqual({...mixed,slots:[-1,c,-1,b,-1,-1,-1,1],size:2,followers:2,street:[false,false]});
});

test('SET_GROUP_MEMBER evicts the first street slot when full and spares all mission members',async({page})=>{
 const ids=await stage(page,8),{mission:[a,b,c,d,e,f,last],first,later}=ids;
 const result=await page.evaluate(({mission,group,first,later})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const add=(i:number)=>w.setGroupMember(group,mission[i]);
  add(0);const joins=[g.join(first)];
  add(1);joins.push(g.join(later));
  add(2);add(3);add(4);
  const full=g.readGroup();
  add(5);const replaced=g.readGroup();
  // At 0x42d7b4 removal precedes AddFollower's duplicate check. Asking for
  // the existing leader's first follower again leaves the released slot empty.
  add(0);const vacant=g.readGroup();
  add(6);const protectedGroup=g.readGroup();
  add(7);
  return {joins,full,replaced,vacant,protectedGroup,blocked:g.readGroup(),extra:w.pedIsInGroup(mission[7],group)};
 },ids);
 const full={slots:[a,first,b,later,c,d,e,1],size:7,followers:7,protected:5,street:[true,true],owned:[false,false]};
 expect(result.joins).toEqual(['joined','joined']);
 expect(result.full).toEqual(full);
 expect(result.replaced).toEqual({...full,slots:[a,f,b,later,c,d,e,1],protected:6,street:[false,true]});
 expect(result.vacant).toEqual({...full,slots:[a,f,b,-1,c,d,e,1],size:6,followers:6,protected:6,street:[false,false]});
 expect(result.protectedGroup).toEqual({...full,slots:[a,f,b,last,c,d,e,1],protected:7,street:[false,false]});
 expect(result.blocked).toEqual(result.protectedGroup);
 expect(result.extra).toBe(false);
});
