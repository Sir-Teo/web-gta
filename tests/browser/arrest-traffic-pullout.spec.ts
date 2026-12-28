import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {stagePassengers} from './trafficPassengers';

for(const seat of ['driver',0] as const)test(`06E4 keeps a borrowed traffic ${seat==='driver'?'driver':'passenger'} through a lock refusal and pull-out`,async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,seat==='driver'?0:1);
 const result=await page.evaluate(async({seat,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const car=g.passengerCar,id=g.passengerHandle,crowd=g.pedestrians(),view=crowd.playerPedScanner;
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(condition:()=>boolean,ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(!condition()&&g.gameTimeMs()<end)await frame();
   return condition();
  };
  await entry.clips.load(car.animGroup);
  // The scan position at x=2503 puts the passenger doorway against a
  // fixed road mesh. Leave it before testing either doorway, even when
  // the collision chunk hasn't reached the query pipeline yet.
  const clear=(slot:'driver'|0)=>entry.roomAtSeat(car,slot,(c:any)=>!crowd.people.some((p:any)=>p.collider.handle===c.handle));
  for(const x of [2501,2499,2507,2510]){
   g.placeFleetCar(`handle:${car.body.handle}`,x,g.groundAt(x,1680,30)+.7,1680,0);
   const moved=g.gameFrame();
   while(g.gameFrame()===moved)await frame();
   if(clear('driver')&&clear(seat))break;
  }
  if(!clear('driver')||!clear(seat))throw Error('Traffic car needs clear approach and pull-out doors');
  const query=()=>seat==='driver'?w.vehicleDriver(id):w.pedInPassengerSeat(id,seat);
  const target=query(),rider=m.peds.entity(target),ref=m.world.scriptPedCarried(rider)?.driveScan;
  if(!(target>1&&ref?.body===rider&&view.references.includes(ref)&&rider.seat===seat))throw Error('Expected a borrowed traffic seat');
  const driver=g.traffic().scriptDriverInSeat(car);
  const point=car.worldPoint(entry.doorPoint(car,'left')),centre=car.body.translation();
  const dx=point.x-centre.x,dz=point.z-centre.z,scale=.75/Math.hypot(dx,dz);
  const x=point.x+dx*scale,z=point.z+dz*scale;
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:g.groundAt(x,z,point.y+5)});
  if(!await wait(()=>!!m.peds.entity(actor),5000))throw Error('Officer failed to load');
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  w.givePedWeapon(actor,3,1);
  w.setVehicleDoorLock(id,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  if(!await wait(()=>cop.order?.door?.phase==='locked',5000))throw Error('Missing locked-door attempt');
  const locked=cop.view.reactionName;
  if(!await wait(()=>cop.order?.refusedCar===car&&cop.order.attack?.car===car,3000))throw Error('Missing locked-car fallback');
  // No warp or replacement. The officer must reconsider the live occupant.
  const seated=()=>m.peds.entity(target)===rider&&m.peds.rideOf(target)?.seat===seat&&w.pedVehicle(target)===id;
  const refused=seated()&&query()===target;
  w.setVehicleDoorLock(id,1);
  // Observe the opener handed to the civilian's post-jacking reaction.
  const spawn=crowd.spawnJacked;
  let opener=false;
  crowd.spawnJacked=function(...args:any[]){
   if(args[10]?.car===car)opener=args[10].ped===cop;
   return spawn.apply(this,args);
  };
  let pair,mid,lost=false,wrongDriver=false;
  const phases=new Set<string>(),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<12000){
   const body=m.peds.entity(target),door=cop.order?.door;
   phases.add(door?.phase??(cop.order?.attack?'attack':'foot'));
   lost||=!m.peds.exists(target)||cop.order?.target!==target||w.scriptTaskStatus(actor,arrest)!==1;
   if(seat!=='driver')wrongDriver||=car.driverOut||g.traffic().scriptDriverInSeat(car)!==driver;
   const pose=entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.insideVehicle)?.pose;
   if(pose&&/pullout/i.test(cop.view.reactionName))pair??={
    officer:cop.view.reactionName,victim:pose.clip,seat:pose.seat,retained:seated()&&ref.body===rider,
   };
   if(seat==='driver'&&!mid&&pose?.seconds>.35){
    w.setPedHealth(target,61);m.peds.setArmour(target,17);
    mid={health:w.pedHealth(target),armour:m.peds.armourOf(target),seconds:pose.seconds};
   }
   if(body?.actor||!m.peds.exists(target))break;
   await frame();
  }
  crowd.spawnJacked=spawn;
  const foot=m.peds.entity(target);
  return {locked,refused,opener,pair,mid,health:foot?.health,armour:foot?.armour,lost,wrongDriver,phases:[...phases],elapsed:g.gameTimeMs()-start,
   outside:!!foot?.actor&&crowd.hasPed(foot)&&!m.peds.rideOf(target),empty:query()===-1,
   same:!!foot?.actor&&m.peds.handleOf(foot)===target&&ref.body===foot&&m.world.scriptPedCarried(foot)?.driveScan===ref,
   arrested:w.hasCharBeenArrested(target),reaction:foot?.view?.reactionName};
 },{seat,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('Traffic 703',seat,JSON.stringify(result));
 expect(result.locked).toMatch(/locked.*lhs/i);
 expect(result).toMatchObject({refused:true,lost:false,wrongDriver:false,arrested:false});
 const side=seat==='driver'?/lhs/i:/rhs/i;
 expect(result.pair).toMatchObject({seat:seat==='driver'?0:1,retained:true,officer:expect.stringMatching(/pullout/i),victim:expect.stringMatching(/jacked/i)});
 expect(result.pair!.officer).toMatch(side);
 expect(result.pair!.victim).toMatch(side);
 expect(result).toMatchObject({outside:true,empty:true,same:true,opener:true});
 if(seat==='driver')expect(result).toMatchObject({mid:{health:61,armour:17},health:61,armour:17});
});
