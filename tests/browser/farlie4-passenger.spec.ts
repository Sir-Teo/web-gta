import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const stay of [false,true])test('FARLIE4 passenger '+(stay?'stays when ordered':'leaves after CJ takes the Manana'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async stay=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  w.clearExcitingStuffFromArea({x:2506,y:-1681,z:12.6},30,true,true);
  const id=m.vehicles.create(410,{x:2506,y:-1681,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await entry.clips.load(car.animGroup);
  // FARLIE4 gives the passenger a drive-by task and a custom reaction
  // to the player entering the car. Use its original decision and crew setup.
  const {start}=readScmHeader(bytes).missions[54];
  const driver=m.peds.createInCar(24,121,id,'driver'),guard=m.peds.createInCar(24,122,id,0);
  while(!car.canStepOut()||!car.wheelGround.some(Boolean)||!m.peds.entity(driver)||!m.peds.entity(guard))await new Promise(requestAnimationFrame);
  const space=new Uint8Array([...bytes.subarray(start+362,start+444),...bytes.subarray(start+5140,start+5247),78,0]);
  const t=m.runtime.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
  t.locals.setInt32(147*4,driver,true);t.locals.setInt32(148*4,guard,true);
  const status=t.run(g.gameTimeMs(),100,1);
  if(status!=='terminated')throw Error('FARLIE4 crew commands failed '+status+' '+t.ip);
  if(stay)w.setPedFlag(guard,'stayInCarOnJack',true);
  const rider=m.peds.entity(guard);
  let entered=0,left=0;
  const gotIn=entry.onGotIn;
  entry.onGotIn=(vehicle:any)=>{entered=g.gameTimeMs();gotIn(vehicle);};
  const side='left';
  const door=car.worldPoint(entry.doorPoint(car,side)),centre=car.car.body.translation();
  const dx=door.x-centre.x,dz=door.z-centre.z,k=1.1/Math.hypot(dx,dz);
  const x=door.x+dx*k,z=door.z+dz*k,y=g.groundAt(x,z,door.y+4);
  if(y===null)throw Error('Missing ground by scripted car');
  g.placePlayer(x,y+.025,z);
  while(!g.sim.player.grounded)await new Promise(requestAnimationFrame);
  if(!entry.enter(car)||entry.side!==side)throw Error('Cannot enter through the '+side+' door');
  const began=g.gameTimeMs();
  while(g.gameTimeMs()-began<9500){
   if(entered&&rider.exitingSeat&&!left)left=g.gameTimeMs();
   if(entered&&(stay?g.gameTimeMs()-entered>3000:m.peds.entity(guard)?.actor))break;
   await new Promise(requestAnimationFrame);
  }
  const actor=m.peds.entity(guard);
  return {entered:entry.seated&&entry.car===car,seated:!!m.peds.rideOf(guard),alive:m.peds.healthOf(guard)>0,
   delay:left?left-entered:null,down:actor?.down??0,flee:actor?.flee??0};
 },stay);
 expect(errors).toEqual([]);
 expect(result).toMatchObject({entered:true,seated:stay,alive:true,down:0,flee:0});
 if(stay)expect(result.delay).toBeNull();
 else expect(result.delay).toBeGreaterThanOrEqual(300);
});
