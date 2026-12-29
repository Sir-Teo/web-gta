import {expect,test} from '@playwright/test';
import {TASK} from '../../src/ped/nativeDecisionMaker';
import {stagePassengers} from './trafficPassengers';
import {STAT_PEOPLE_YOUVE_WASTED} from '../../src/engine/ScmGameState';

test('a burning traffic car evacuates named and unqueried passengers through the same event',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const car=g.passengerCar,v=g.passengerHandle,refs=g.passengerRefs,people=refs.map((r:any)=>r.body);
  const named=w.pedInPassengerSeat(v,1);
  const calls:any[]=[],flee=crowd.startVehicleFireFlee.bind(crowd);
  crowd.startVehicleFireFlee=(p:any,c:any,safe:number)=>{
   flee(p,c,safe);
   if(c===car)calls.push({p,event:p.event?.type,safe:p.fleePlayer?.safe});
  };
  for(const [i,p] of people.entries()){p.decisionMaker=2;p.health=85-i;p.armour=20+i;}
  car.onIgnition(car);
  const deadline=g.gameTimeMs()+5000;
  while(refs.some((r:any)=>!r.body.actor)&&g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
  return {count:w.vehiclePassengerCount(v),seats:refs.map(({body:p}:any,i:number)=>{
   const seen=calls.filter(call=>call.p===p);
   return {walked:crowd.hasPed(p)&&p.lastVehicle===car,model:p.modelRef===people[i].model,vitals:p.health===85-i&&p.armour===20+i,
    linked:i===1?m.peds.entity(named)===p&&!m.peds.rideOf(named):m.peds.handleOf(p)===undefined,
    calls:seen.length,event:seen[0]?.event,safe:seen[0]?.safe};
  })};
 });
 console.log('Passenger fire',JSON.stringify(result));
 expect(result).toEqual({count:0,seats:Array(3).fill({walked:true,model:true,vitals:true,linked:true,calls:1,event:79,safe:15})});
});

test('a stopped unqueried passenger dies by the door and a forced passenger stays in the seat',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,2);
 const result=await page.evaluate(async stat=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,gun=g.weapons(),stats=m.runtime.game.stats;
  const car=g.passengerCar,v=g.passengerHandle,[front,rear]=g.passengerRefs,old=front.body;
  const forced=w.pedInPassengerSeat(v,1);
  m.adapterRef.setCharForceDieInCar(forced,true);
  const targets=gun.seatedPeds(false,car.car.body.handle);
  const before=stats.get(stat);
  const hits=[rear,front].map(({body}:any)=>gun.damageSeated(targets.find((t:any)=>t.rider===body),10000,22,false,3,'ped'));
  const deadline=g.gameTimeMs()+5000;
  while(!front.body.actor&&g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
  return {hits,credits:stats.get(stat)-before,count:w.vehiclePassengerCount(v),free:w.vehiclePassengerSeatIsFree(v,0),
   corpse:front.body!==old&&!!front.body.actor&&front.body.health===0&&front.body.lastVehicle===car,
   passive:m.peds.handleOf(front.body)===undefined,hit:front.body.lastWeaponDamage,cj:front.body.lastDamagedBy?.player,
   forced:m.peds.entity(forced)===rear.body&&rear.body.diedInSeat&&rear.body.health===0&&w.pedInPassengerSeat(v,1)===forced};
 },STAT_PEOPLE_YOUVE_WASTED);
 console.log('Passenger deaths',JSON.stringify(result));
 expect(result).toEqual({hits:['killed','killed'],credits:2,count:1,free:true,corpse:true,passive:true,hit:22,cj:true,forced:true});
});

test('a traffic explosion accounts for each occupant once even when only one passenger is named',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,3);
 const result=await page.evaluate(async stat=>{
  // Resolve the IDE rows independently of the renderer's resident roster.
  const text=await (await fetch('/play/world/files/data/peds.ide')).text();
  const ids=new Map<string,number>();
  for(const row of text.matchAll(/^\s*(\d+)\s*,\s*(\w+)\s*,/gm))ids.set(row[2].toLowerCase(),Number(row[1]));
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,game=m.runtime.game;
  const car=g.passengerCar,v=g.passengerHandle;
  const driver=g.pedestrians().playerPedScanner.references.find((r:any)=>r?.body?.car===car&&r.body.seat==='driver');
  const crew=[driver,...g.passengerRefs].map(r=>r.body);
  const models=crew.map(p=>{
   const id=ids.get(p.model.toLowerCase());
   if(id===undefined)throw Error(`No peds.ide row for ${p.model}`);
   return id;
  });
  const handle=w.pedInPassengerSeat(v,1),before=game.stats.get(stat);
  const named=crew.map(p=>m.peds.handleOf(p)!==undefined);
  const prior=models.map(id=>game.modelsKilledByPlayer(id));
  car.blowUp();
  return {models,named,perModel:models.map((id,i)=>game.modelsKilledByPlayer(id)-prior[i]),
   credits:game.stats.get(stat)-before,dead:g.passengerRefs.map(({body:p}:any)=>p.health===0&&p.diedInSeat&&p.renderScorched),
   same:m.peds.entity(handle)===g.passengerRefs[1].body};
 },STAT_PEOPLE_YOUVE_WASTED);
 console.log('Passenger blast',JSON.stringify(result));
 expect(new Set(result.models).size).toBe(4);
 expect(result).toMatchObject({named:[false,false,true,false],perModel:[1,1,1,1],credits:4,dead:[true,true,true],same:true});
});

test('a hit on the traffic driver sends named and unnamed witnesses fleeing without copying the wound',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,2);
 const result=await page.evaluate(async task=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,gun=g.weapons();
  const car=g.passengerCar,v=g.passengerHandle,refs=g.passengerRefs,handle=w.pedInPassengerSeat(v,1);
  const normal=m.decisionMaker.bind(m);
  m.decisionMaker=(slot:number)=>slot===99?new Map([[9,[{task,chances:[100,100,100,100],inVehicle:true,onFoot:false}]]]):normal(slot);
  for(const ref of refs){ref.body.decisionMaker=99;ref.body.armour=10;ref.body.health=63;}
  const target=gun.seatedPeds().find((t:any)=>t.car===car&&t.kind==='traffic');
  const hit=gun.damageSeated(target,10,22,false,3,'ped');
  const event=w.getCharHighestPriorityEvent(handle),deadline=g.gameTimeMs()+5000;
  while(refs.some((r:any)=>!r.body.actor)&&g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
  return {hit,event,count:w.vehiclePassengerCount(v),same:m.peds.entity(handle)===refs[1].body,anonymous:m.peds.handleOf(refs[0].body)===undefined,
   passengers:refs.map(({body:p}:any)=>({safe:p.fleePlayer?.safe,tracks:!!p.fleePlayer?.tracked,health:p.health,armour:p.armour,
    wounded:p.lastWeaponDamage!==undefined||p.lastDamagedBy!==undefined}))};
 },TASK.smartFleeEntity);
 console.log('Passenger witnesses',JSON.stringify(result));
 expect(result).toEqual({hit:'hit',event:9,count:0,same:true,anonymous:true,
  passengers:Array(2).fill({safe:60,tracks:true,health:63,armour:10,wounded:false})});
});

test('an overturned traffic passenger crawls out after the timer and a flagged passenger stays put',async({page})=>{
 test.setTimeout(90000);
 await stagePassengers(page,2);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const car=g.passengerCar,v=g.passengerHandle,[out,kept]=g.passengerRefs,handle=w.pedInPassengerSeat(v,1);
  w.setPedFlag(handle,'getOutUpsideDownCar',false);w.setUpsideDownVehicleNotDamaged(v,true);
  const body=car.car.body,q={x:0,y:0,z:1,w:0},start=g.gameTimeMs();
  body.setRotation(q,true);body.setNextKinematicRotation(q);
  let delay,started;
  while(!out.body.actor&&g.gameTimeMs()-start<8000){
   if(out.body.leaveAfterMs!==undefined)delay??=g.gameTimeMs()-start;
   if(out.body.exitingSeat)started??=g.gameTimeMs()-start;
   await new Promise(requestAnimationFrame);
  }
  return {delay,started,count:w.vehiclePassengerCount(v),out:!!out.body.actor&&out.body.lastVehicle===car,
   passive:m.peds.handleOf(out.body)===undefined,kept:kept.body.car===car&&m.peds.entity(handle)===kept.body&&m.peds.rideOf(handle)?.seat===1};
 });
 console.log('Passenger overturn',JSON.stringify(result));
 expect(result).toMatchObject({count:1,out:true,passive:true,kept:true});
 expect(result.delay).toBeGreaterThanOrEqual(2000);
 expect(result.started).toBeGreaterThanOrEqual(2100);
});

test('vehicle fire reaches named occupants with a cleared response and skips seated group followers',async({page})=>{
 await stagePassengers(page,2);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const car=g.passengerCar,v=g.passengerHandle;
  const driver=w.vehicleDriver(v),rider=w.pedInPassengerSeat(v,0),follower=w.pedInPassengerSeat(v,1);
  const dm=m.runtime.game.decisionMakers.load(2,false);
  w.clearPedDecisionMakerEventResponse(dm,79);
  for(const h of [driver,rider,follower])w.setPedDecisionMaker(h,dm);
  const group=w.createGroup();w.setGroupLeader(group,1);w.setGroupMember(group,follower);
  const seen:number[][]=[],clear=m.world.clearScriptPedEvents;
  m.world.clearScriptPedEvents=()=>{
   const events=[driver,rider,follower].map(h=>w.getCharHighestPriorityEvent(h));
   if(events.includes(79))seen.push(events);
   clear();
  };
  car.onIgnition(car);
  const deadline=g.gameTimeMs()+1000;
  while(g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
  return {seen,driver:w.vehicleDriver(v)===driver,count:w.vehiclePassengerCount(v)};
 });
 expect(result).toEqual({seen:[[79,79,0]],driver:true,count:2});
});
