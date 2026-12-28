import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const driver of ['CJ','NPC'] as const)test(`824 keeps ${driver} at the pullout point when the car moves after 1.7s`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({driver,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const until=async(check:()=>boolean,what:string)=>{
   const end=g.gameTimeMs()+10000;
   while(!check()&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
   if(!check())throw Error('Timed out waiting for '+what);
  };
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),player=driver==='CJ';
  await entry.clips.load(car.animGroup);
  const victim=player?1:m.peds.createInCar(4,'MALE01',id,'driver');
  await until(()=>car.canStepOut()&&car.wheelGround.some(Boolean)&&(player||!!m.peds.entity(victim)),'a stopped Greenwood');
  if(player)w.warpPedIntoCar(1,id);
  w.setVehicleDoorLock(id,2);
  const point=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  const actor=m.peds.create(6,'LAPD1',{x:point.x-.6,y:-point.z,z:-100});
  await until(()=>!!m.peds.entity(actor),'the officer');
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  w.givePedWeapon(actor,3,1);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target:victim},arrest);
  await until(()=>cop.order?.refusedCar===car,'the lock refusal');
  w.setVehicleDoorLock(id,1);
  const pose=()=>player?entry.pose():entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.insideVehicle)?.pose;
  const jacked=()=>/jacked.*lhs/i.test(pose()?.clip??'');
  await until(()=>jacked()&&/pullout.*lhs/i.test(cop.view.reactionName),'the paired pullout');
  // 648dbc switches the lineup task to mode 2 on the first update after 1.7 s.
  // Until the 2.9 s victim clip ends, the seat stays occupied but the anchor no longer moves.
  await until(()=>jacked()&&pose().seconds>1.85,'the world-space part of the victim clip');
  const anchor=()=>{
   const p=pose();
   if(player)return {...g.sim.player.position};
   return {...(p.crawl?.position??car.worldPoint(p.local))};
  };
  const before=anchor(),seconds=pose().seconds,origin=m.vehicles.positionOf(id);
  const held=car.worldPoint(entry.seatDoorPoint(car,'driver',1.7/(174/60)));
  const alignmentError=Math.hypot(before.x-held.x,before.z-held.z);
  const pair=cop.order.door;
  if(pair?.phase!=='pullout'||!(pair.time<pair.clip.clip.duration-.2))throw Error('Expected both clips to be running');
  // Native CAR_jackedLHS ends at (-2304,-829)/1024 relative to the held origin.
  const root=car.worldPoint({x:-2304/1024,y:-829/1024,z:0}),centre=car.body.translation();
  const expected={x:before.x+root.x-centre.x,z:before.z+root.z-centre.z};
  m.vehicles.setPosition(id,{...origin,y:origin.y+5});
  await until(()=>jacked()&&pose().seconds>seconds+.15,'continued animation after moving the car');
  const after=anchor(),seated=w.vehicleDriver(id)===victim,travel=m.vehicles.positionOf(id).y-origin.y;
  // The 820 opener still uses mode 0 until his own clip ends. His actor
  // and visible pose follow the moved door while the victim stays behind.
  const door=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  const distance=(p:{x:number;z:number})=>Math.hypot(p.x-door.x,p.z-door.z);
  const opener={active:cop.order?.door===pair&&pair.phase==='pullout',time:pair.time,duration:pair.clip?.clip.duration,
   actorGap:distance(cop.actor.player.position),renderGap:distance(cop.view.root.position)};
  await until(()=>w.pedVehicle(victim)!==id&&(player||!!m.peds.entity(victim)?.actor),'victim release');
  const out=player?g.sim.player.position:m.peds.entity(victim).actor.player.position;
  return {seconds,seated,travel,opener,alignmentError,drift:Math.hypot(after.x-before.x,after.z-before.z),
   releaseError:Math.hypot(out.x-expected.x,out.z-expected.z),arrested:w.hasCharBeenArrested(victim),faults:g.state().subsystemFaults};
 },{driver,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('824 held origin',driver,JSON.stringify(result));
 expect(result).toMatchObject({seated:true,arrested:false,faults:[]});
 expect(result.travel).toBeCloseTo(5,1);
 expect(result.alignmentError).toBeLessThan(.03);
 expect(result.drift).toBeLessThan(.03);
 expect(result.releaseError).toBeLessThan(.1);
 expect(result.opener.active).toBe(true);
 expect(result.opener.actorGap).toBeLessThan(.06);
 expect(result.opener.renderGap).toBeLessThan(.06);
 expect(errors).toEqual([]);
});
