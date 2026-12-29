import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const mode of ['left','right','stay'] as const)test(`SYND4 reacts when CJ takes the Broadway (${mode})`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async mode=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  w.clearExcitingStuffFromArea({x:2491,y:-1668,z:12.6},30,true,true);
  const id=m.vehicles.create(575,{x:2491,y:-1668,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await entry.clips.load(car.animGroup);
  const driver=m.peds.createInCar(23,'JIZZY',id,'driver'),guard=m.peds.createInCar(24,163,id,0);
  while(!car.canStepOut()||!car.wheelGround.some(Boolean)||!m.peds.entity(driver)||!m.peds.entity(guard))await new Promise(requestAnimationFrame);
  w.setPedDecisionMaker(driver,m.runtime.game.decisionMakers.load(0,false));
  w.setPedDecisionMaker(guard,m.runtime.game.decisionMakers.load(2,false));
  if(mode==='stay')w.setPedFlag(guard,'stayInCarOnJack',true);

  // Run the original 080E branches at their mission offsets, once per script pass.
  const {start}=readScmHeader(bytes).missions[61],space=new Uint8Array(9485);
  space.set(bytes.subarray(start+9272,start+9474),9272);
  space.set([1,0,4,0,2,0,1],9474); // WAIT 0, GOTO -9272
  new DataView(space.buffer).setInt32(9481,-9272,true);
  const events:number[][]=[],read=w.getCharHighestPriorityEvent.bind(w);
  w.getCharHighestPriorityEvent=(h:number)=>{
   const event=read(h);
   if((h===driver||h===guard)&&(event===7||event===17))events.push([h===driver?39:87,event]);
   return event;
  };
  const t=m.runtime.start(9272,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
  t.locals.setInt32(39*4,driver,true);t.locals.setInt32(87*4,guard,true);

  const side=mode==='right'?'right':'left';
  const door=car.worldPoint(entry.doorPoint(car,side)),centre=car.car.body.translation();
  const dx=door.x-centre.x,dz=door.z-centre.z,k=.8/Math.hypot(dx,dz);
  const x=door.x+dx*k,z=door.z+dz*k,y=g.groundAt(x,z,door.y+4);
  if(y===null)throw Error('Missing ground by scripted car');
  g.placePlayer(x,y+.025,z);
  while(!g.sim.player.grounded)await new Promise(requestAnimationFrame);
  if(!entry.enter(car)||entry.side!==side)throw Error('Cannot enter through the '+side+' door');
  const began=g.gameTimeMs(),orders=()=>[driver,guard].map(h=>m.peds.entity(h)?.order?.kind??null);
  while(g.gameTimeMs()-began<10000){
   const [flight,attack]=orders();
   if(entry.seated&&flight==='smartFlee'&&(mode==='stay'||attack==='killPed'))break;
   await new Promise(requestAnimationFrame);
  }
  return {events,orders:orders(),entered:entry.seated&&entry.car===car,seats:[driver,guard].map(h=>!!m.peds.rideOf(h))};
 },mode);
 expect(errors).toEqual([]);
 expect(result).toEqual({entered:true,seats:[false,mode==='stay'],orders:['smartFlee',mode==='stay'?null:'killPed'],
  events:mode==='right'?[[87,7],[39,7]]:mode==='left'?[[39,7],[87,17]]:[[39,7]]});
});
