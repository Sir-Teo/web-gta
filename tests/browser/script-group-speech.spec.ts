import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function seatRecruit(page:Page,checkSlots=false){
 test.setTimeout(90000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(checkSlots=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  m.runtime.game.stats.set(68,400);m.runtime.game.stats.set(64,400);
  const others=Array.from({length:checkSlots?5:0},(_,i)=>m.peds.create(4,'MALE01',{...p,x:p.x+3+i*1.5,z:-100}));
  return {ped:m.peds.create(8,'FAM1',{...p,y:p.y+2.5,z:-100}),car:m.vehicles.create(492,{...p,x:p.x-4,z:-100},0),others};
 },checkSlots);
 await page.waitForFunction(({ped,car,others})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.gameTimeMs()>=7000&&m.peds.entity(ped)?.actor&&m.vehicles.entity(car)&&others.every(h=>m.peds.entity(h)?.actor)&&
   !g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
 },ids);
 const start=await page.evaluate(({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,body=m.peds.entity(ped);
  const joined=g.pedestrians().groupControl('forward',{handle:body.collider.handle});
  const queued=w.pedIsTalking(ped);
  // Rebuild the mission body in the same tick, before its answer has loaded.
  w.warpPedIntoCarAsPassenger(ped,car,0);
  return {joined,queued,member:m.playerGroup.isFollower(ped),at:g.gameTimeMs()};
 },ids);
 expect(start).toMatchObject({joined:'joined',queued:true,member:true});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.rider,ids.ped);
 const seated=await page.evaluate(({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {at:g.gameTimeMs(),queued:w.pedIsTalking(ped),passenger:w.pedVehicle(ped)===car};
 },ids);
 expect(seated).toMatchObject({queued:true,passenger:true});
 expect(seated.at-start.at).toBeLessThan(2500);
 return {ids,start};
}

test('a mission recruit answers from the passenger seat and keeps talking on foot',async({page})=>{
 const {ids,start}=await seatRecruit(page);
 // Move him back on the first speaking frame so even a short answer spans both bodies.
 const speaking=await (await page.waitForFunction(({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,a=g.state().audio.native;
  const key='script:'+m.vehicles.entity(car).car.body.handle+':0';
  const view=g.occupants().views.get(key)?.view;
  if(a.groupComments!==2||!w.pedIsTalking(ped)||!view?.talkingJaw?.applied)return;
  const p=w.pedPosition(1),at=g.gameTimeMs();
  const reply=a.banks.slots.find(([slot,bank]:number[])=>slot>=20&&slot<25&&(bank===650||bank===651));
  w.warpPedFromCarToCoord(ped,p.x+3,p.y,-100);
  return {at,reply};
 },ids,{timeout:12000})).jsonValue();
 expect(speaking!.at-start.at).toBeGreaterThanOrEqual(2500);
 expect(speaking!.reply).toBeDefined();
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(h);
  return p?.actor&&p.view.talkingJaw?.applied&&m.runtime.world.pedIsTalking(h);
 },ids.ped,{timeout:5000});
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling();
  return !m.runtime.world.pedIsTalking(h)&&!m.peds.entity(h).view.talkingJaw?.applied;
 },ids.ped);
 expect(await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),a=g.state().audio.native;
  return {played:a.groupComments,member:m.playerGroup.isFollower(h),faults:g.state().subsystemFaults};
 },ids.ped)).toEqual({played:2,member:true,faults:[]});
});

test('a dead mission passenger keeps his pending answer until deletion frees the slot',async({page})=>{
 const {ids,start}=await seatRecruit(page,true);
 await page.waitForFunction(({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),a=g.state().audio.native;
  const key='script:'+m.vehicles.entity(car).car.body.handle+':0';
  return a.groupComments===1&&m.runtime.world.pedIsTalking(ped)&&g.occupants().views.get(key)?.view.inVehiclePose&&
   a.banks.slots.some(([slot,bank]:number[])=>slot>=20&&slot<25&&(bank===650||bank===651));
 },ids,{timeout:5000});
 const killed=await page.evaluate(({ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  m.runtime.world.killPed(ped);
  return {time:g.gameTimeMs(),dead:m.peds.isDead(ped)};
 },ids);
 expect(killed.dead).toBe(true);
 expect(killed.time-start.at).toBeLessThan(2500);
 await page.waitForFunction(t=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>=t+150&&!g.pedestrians().populationStreamingBusy();
 },killed.time);
 const output=await page.evaluate(async({ids:{ped,car,others},deadline})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const key='script:'+m.vehicles.entity(car).car.body.handle+':0';
  // Android protects a recruitment reply while the dead body is still retained.
  // DELETE_CHAR retires the speaker even though the delay has not elapsed.
  const beforeDeadline=g.gameTimeMs()<deadline;
  const held=m.peds.isDead(ped)&&w.pedIsTalking(ped)&&!!g.occupants().views.get(key)?.view;
  w.deletePed(ped);
  // Every NPC slot should be available again, including the cancelled reply's slot.
  others.forEach((h,i)=>w.pedSayScript(h,5809+i,false,true,false));
  const busy=others.filter(h=>w.pedIsTalking(h)).length;
  let jaw=false;
  while(g.gameTimeMs()<deadline+1200){
   await new Promise(requestAnimationFrame);
   if(g.occupants().views.get(key)?.view.talkingJaw?.applied)jaw=true;
  }
  return {beforeDeadline,held,busy,jaw,played:g.state().audio.native.groupComments,removed:!m.peds.exists(ped),
   visible:!!g.occupants().views.get(key)?.view,faults:g.state().subsystemFaults};
 },{ids,deadline:start.at+2500});
 expect(output).toEqual({beforeDeadline:true,held:true,busy:5,jaw:false,played:1,removed:true,visible:false,faults:[]});
});
