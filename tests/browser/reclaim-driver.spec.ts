import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [mission,name,model,driver,startDm,endDm,slot,mode='normal'] of [
 [23,'CRASH3',429,50,365,413,52],
 [23,'CRASH3 protected',429,50,365,413,52,'protected'],
 [23,'CRASH3 released',429,50,365,413,52,'released'],
 [23,'CRASH3 cleared',429,50,365,379,52],
 [46,'TRUTH1',531,162,405,453,97],
] as const)test(name+' driver follows the assigned carjacking response',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async({mission,model,driver,startDm,endDm,slot,mode})=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start}=readScmHeader(bytes).missions[mission];
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,entry=g.carEntry();
  // Load the actual mission table, clear event 7 and (except in the
  // control case) assign the driver's task 1000. Preserve his handle.
  const space=new Uint8Array([...bytes.subarray(start+startDm,start+endDm),78,0]);
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
  if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Decision setup failed');
  const dm=t.locals.getInt32(slot*4,true);
  w.clearExcitingStuffFromArea({x:2506,y:-1681,z:12.6},30,true,true);
  const id=m.vehicles.create(model,{x:2506,y:-1681,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await entry.clips.load(car.animGroup);
  const h=m.peds.createInCar(24,driver,id,'driver');
  while(!car.canStepOut()||!car.wheelGround.some(Boolean)||!m.peds.entity(h))await new Promise(requestAnimationFrame);
  w.setPedDecisionMaker(h,dm);
  if(mode==='protected')w.setPedCantBeDraggedOut(1,true);
  const door=car.worldPoint(entry.doorPoint(car,'left')),centre=car.car.body.translation();
  const dx=door.x-centre.x,dz=door.z-centre.z,k=1.1/Math.hypot(dx,dz);
  const x=door.x+dx*k,z=door.z+dz*k,y=g.groundAt(x,z,door.y+4);
  if(y===null)throw Error('Missing ground by scripted car');
  g.placePlayer(x,y+.025,z);
  while(!g.sim.player.grounded)await new Promise(requestAnimationFrame);
  if(!entry.enter(car)||entry.side!=='left')throw Error('Cannot enter through the left door');
  const began=g.gameTimeMs();
  let entered=false,reclaimed=false,approach=false,pulled=false,stoodAt=0,fight=false,destroy=false;
  while(g.gameTimeMs()-began<24000){
   const ped=m.peds.entity(h);
   if(entry.seated&&entry.car===car)entered=true;
   if(ped?.stealBack&&!approach){
    approach=true;
    if(mode==='released')m.peds.releaseToPopulation(h);
   }
   if(entry.phase==='draggedOut')pulled=true;
   if(entered&&ped?.actor&&!ped.down&&!stoodAt)stoodAt=g.gameTimeMs();
   if(entered&&stoodAt&&g.gameTimeMs()-stoodAt>3000&&!ped?.stealBack&&(mode!=='normal'||endDm===379))break;
   if(ped?.order?.kind==='killPed'&&ped.retaliate>0){fight=true;break;}
   if(ped?.order?.kind==='destroyCar'){destroy=true;break;}
   if(entered&&m.peds.driverOf(id)===h&&ped?.rider){reclaimed=true;break;}
   await new Promise(requestAnimationFrame);
  }
  return {entered,stood:!!stoodAt,approach,pulled,fight,destroy,reclaimed,healthy:m.peds.healthOf(h)>0,errors:g.state().subsystemFaults};
 },{mission,model,driver,startDm,endDm,slot,mode});
 const assigned=endDm!==379,attacks=assigned&&mode==='normal';
 expect(result).toEqual({entered:true,stood:true,approach:assigned,pulled:attacks,fight:attacks,
  destroy:mode==='protected',reclaimed:false,healthy:true,errors:[]});
});
