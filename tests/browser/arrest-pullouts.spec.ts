import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const cases=[
 {seat:'driver',reboard:false,swap:false},
 {seat:'driver',reboard:false,swap:true},
 ...(['driver',0,1,2] as const).map(seat=>({seat,reboard:true,swap:false})),
] as const;

for(const {seat,reboard,swap} of cases)test(swap?
 '06E4 pulls out the replacement driver but keeps pursuing the original suspect':reboard?
 `06E4 pulls an NPC from ${seat==='driver'?'the driver seat':'passenger seat '+seat} after reboarding an unlocked car`:
 '06E4 reconsiders pulling out an NPC driver when the car unlocks without reboarding',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({seat,reboard,swap,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(condition:()=>boolean,ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(!condition()&&g.gameTimeMs()<end)await frame();
   return condition();
  };
  const car=m.vehicles.create(596,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(car);
  const v=m.vehicles.entity(car);
  await entry.clips.load(v.animGroup);
  const target=m.peds.createInCar(4,'MALE01',car,seat);
  const victim=swap?m.peds.create(4,'WMYBU',{x:2510,y:-1675,z:13.5}):target;
  if(seat!=='driver')w.warpPedIntoCar(1,car);
  if(!await wait(()=>v.canStepOut()&&v.wheelGround.some(Boolean)&&!!m.peds.entity(target)&&!!m.peds.entity(victim),6000))
   throw Error('Expected a stopped car and seated NPC');
  const point=v.worldPoint(entry.doorPoint(v,'left')),centre=v.body.translation();
  const dx=point.x-centre.x,dz=point.z-centre.z,scale=.75/Math.hypot(dx,dz);
  const x=point.x+dx*scale,z=point.z+dz*scale,y=g.groundAt(x,z,point.y+5);
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:y});
  if(!await wait(()=>!!m.peds.entity(actor),5000))throw Error('Officer failed to load');
  const cop=m.peds.entity(actor),hp=w.pedHealth(1);
  g.setWantedLevel(0);
  w.setPedHealth(target,83);
  if(swap)w.setPedHealth(victim,61);
  w.givePedWeapon(actor,3,1);
  w.setVehicleDoorLock(car,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  if(!await wait(()=>cop.order?.door?.phase==='locked',5000))throw Error('Officer never tried the locked car');
  const lockClip=cop.view.reactionName;
  if(!await wait(()=>cop.order?.door?.phase!=='locked',3000))throw Error('Door attempt never finished');

  // The failed 722 must not repeat. 703 may start after the lock
  // changes, either in the existing car attack or on a fresh reboard.
  if(reboard){
   w.setVehicleDoorLock(car,1);
   w.warpPedFromCarToCoord(target,2510,-1680,13.5);
   if(!await wait(()=>!!m.peds.entity(target)?.actor&&cop.foe===m.peds.entity(target),3000))
    throw Error('06E4 lost its target on foot');
   if(seat==='driver')w.warpPedIntoCar(target,car);
   else w.warpPedIntoCarAsPassenger(target,car,seat);
   if(!await wait(()=>m.peds.rideOf(target)?.seat===seat&&!!m.peds.entity(target),3000))
    throw Error('Original suspect did not reboard');
  }else{
   if(!await wait(()=>cop.order?.attack?.car===v,1500))throw Error('Expected an attack on the locked vehicle');
   w.setVehicleDoorLock(car,1);
  }
  if(swap){
   // After OpenDoor starts the physical door is committed. The victim
   // is resolved again at completion, independently of 06E4's target.
   if(!await wait(()=>cop.order?.door?.phase==='open'&&!!cop.order.door.drag,2500))
    throw Error('Expected the officer to start opening the driver door');
   w.warpPedFromCarToCoord(target,2510,-1680,13.5);
   w.warpPedIntoCar(victim,car);
   if(!await wait(()=>m.peds.driverOf(car)===victim&&!!m.peds.entity(victim),1000)||cop.order?.door?.phase!=='open')
    throw Error('Replacement driver failed to board during OpenDoor');
  }
  const rider=m.peds.entity(victim),start=g.gameTimeMs();
  let pair,getUp,seatedArrest=false,wrongVictim=false,lost=false;
  const phases=new Set<string>(),opened=new Set<number>();
  // The right-side approach must take the officer around the car first.
  while(g.gameTimeMs()-start<15000){
   for(let i=0;i<4;i++)if(Math.abs(v.doors[i+2].ratio)>.5)opened.add(i);
   const seated=w.pedVehicle(victim)===car,door=cop.order?.door;
   if(door)phases.add(door.phase+':'+door.side);
   const pose=entry.npcPoses().find(({pose}:any)=>pose.car===v&&pose.insideVehicle)?.pose;
   if(pose&&/pullout/i.test(cop.view.reactionName))pair??={
    officer:cop.view.reactionName,victim:pose.clip,seat:pose.seat,seated,original:pose.who?.soundSource===rider,
   };
   wrongVictim||=entry.phase==='draggedOut'||w.hasCharBeenArrested(1)||w.pedHealth(1)<hp||
    (seat!=='driver'&&w.vehicleDriver(car)!==1);
   lost||=!m.peds.exists(target)||!m.peds.exists(victim)||cop.order?.target!==target||w.scriptTaskStatus(actor,arrest)!==1;
   const body=m.peds.entity(victim);
   if(body&&w.hasCharBeenArrested(victim)){seatedArrest=seated;break;}
   if(body?.actor&&/^getup/i.test(body.view.reactionName)){getUp=body.view.reactionName;break;}
   await frame();
  }
  const foot=m.peds.entity(victim),suspect=m.peds.entity(target);
  const at=suspect?.actor?.player.position,out=foot?.actor?.player.position;
  const original=swap&&{onFoot:!!at&&m.peds.handleOf(suspect)===target,health:m.peds.healthOf(target),
   offset:at&&Math.hypot(at.x-2510,at.z-1680),victimRange:out&&Math.hypot(out.x-centre.x,out.z-centre.z),
   pursuing:cop.foe===suspect,arrested:!!suspect&&w.hasCharBeenArrested(target)};
  return {original,lockClip,getUp,opened:[...opened],phases:[...phases],pair,seatedArrest,wrongVictim,lost,elapsed:g.gameTimeMs()-start,
   foot:!!foot?.actor,handle:m.peds.handleOf(foot)===victim,health:m.peds.healthOf(victim),
   seated:w.pedVehicle(victim)===car,arrested:!!foot&&w.hasCharBeenArrested(victim),status:w.scriptTaskStatus(actor,arrest),clip:cop.view.reactionName};
 },{seat,reboard,swap,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('703',seat,swap?'swap':reboard?'reboard':'unlock',JSON.stringify(result));
 expect(result.lockClip).toMatch(/locked.*lhs/i);
 expect(result).toMatchObject({seatedArrest:false,wrongVictim:false,lost:false});
 const index=seat==='driver'?0:seat+1,left=index%2===0;
 expect(result.pair).toMatchObject({officer:expect.stringMatching(left?/pullout.*lhs/i:/pullout.*rhs/i),
  victim:expect.stringMatching(left?/jacked.*lhs/i:/jacked.*rhs/i),seat:index,seated:true,original:true});
 expect(result.opened).toEqual([index]);
 expect(result).toMatchObject({foot:true,handle:true,seated:false,health:swap?61:83,arrested:false,status:1,getUp:expect.stringMatching(/^getup/i)});
 if(result.original){
  expect(result.original).toMatchObject({onFoot:true,health:83,arrested:false,pursuing:true});
  expect(result.original.offset).toBeLessThan(1);
  expect(result.original.victimRange).toBeLessThan(5);
 }
});
