import {expect,test,vi} from 'vitest';
import {WorldEmergency} from '../src/simulation/WorldEmergency';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {NativeAccidentManager} from '../src/ped/nativeAccidents';
import {EVENT} from '../src/ped/nativeDecisionMaker';

function fixture(kind:'medic'|'fireman'='medic'){
 const car:any={occupied:false,wrecked:false,disposed:false,driverOut:false,siren:true,autopilot:{},car:{body:{isEnabled:()=>true,isDynamic:()=>true,translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1}),linvel:()=>({x:0,y:0,z:0}),angvel:()=>({x:0,y:0,z:0})},nativeFramePosition:()=>({x:1,y:0,z:0})}};
 const member:any={car,model:kind==='medic'?'laemt1':'lafd1',...(kind==='medic'?{medics:[0,2].map(seat=>({seat,state:'seated',time:0}))}:{aim:{yaw:0,pitch:0}})};
 const host:any=Object.assign(Object.create(WorldEmergency.prototype),{units:kind==='medic'?[member]:[],trucks:kind==='fireman'?[member]:[],seconds:7,driving:{forget:vi.fn()},modelStats:()=>({defend:kind==='medic'?1.4:.8,pedType:kind==='medic'?'MEDIC':'FIREMAN'})});return {car,member,host};
}
for(const kind of ['medic','fireman'] as const)for(const creator of ['ped','vehicle','remote'] as const)test(`${kind} seated damage reports ${creator} death once with native weakness and type`,()=>{
 const {car,member,host}=fixture(kind),seat=kind==='medic'?2:1,state=host.vitals(member,seat);state.health=5000;host.onCrewKilled=vi.fn(()=>{expect(state.health).toBe(0);expect(state.accounted).toBe(true);});
 expect(host.crewShot(car,seat,25,22,false,creator)).toBe('hit');expect(state.health).toBe(kind==='medic'?4965:4980);expect(host.onCrewKilled).not.toHaveBeenCalled();expect(host.crewShot(car,seat,25,22,true,creator)).toBe('killed');expect(host.onCrewKilled).toHaveBeenCalledExactlyOnceWith(car,seat,member.model,creator,kind==='medic'?'MEDIC':'FIREMAN');host.crewShot(car,seat,1000,22,true,creator);expect(host.onCrewKilled).toHaveBeenCalledOnce();expect(state.dead).toBe(true);
});
test.each(['medic','fireman'] as const)('a killed %s driver coasts normally and hands off an accounted corpse once',kind=>{
 const {car,member,host}=fixture(kind),ref={car,seat:0};member.scriptDriver=ref;
 const targets=()=>host.crewSeats().map((p:any)=>p.seat);
 const passenger=kind==='medic'?2:1;
 expect(targets()).toEqual([0,passenger]);
 host.onSeatVehicleEvent=vi.fn();host.onCrewKilled=vi.fn();host.onCrewDiesOut=vi.fn();expect(host.crewShot(car,0,25,22,true,'remote')).toBe('killed');expect(car.driverDead).toBe(true);expect(host.driverOf(car)).toMatchObject({vitals:{health:0,armour:0},dead:true,deathAccounted:true});expect(host.driving.forget).toHaveBeenCalledExactlyOnceWith(car);
 // Keep the driver for the coast and corpse handoff, without another head hit.
 expect(targets()).toEqual([passenger]);
 expect(host.crewShot(car,0,25,22,true,'remote')).toBe('killed');host.seconds=8.99;host.stepDeadDriver(member);expect(host.onCrewDiesOut).not.toHaveBeenCalled();host.seconds=9;host.stepDeadDriver(member);host.stepDeadDriver(member);expect(host.onCrewDiesOut).toHaveBeenCalledExactlyOnceWith(car,member.model,{armour:0,accounted:true});expect(car.driverOut).toBe(true);expect(host.onCrewKilled).toHaveBeenCalledOnce();
 expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(ref,EVENT.damage);
});
test.each(['occupied','wrecked','disposed','out','leaving','foot','missing seat'])('an ineligible %s medic entry receives no damage',kind=>{
 const {car,member,host}=fixture();if(kind==='occupied')car.occupied=true;if(kind==='wrecked')car.wrecked=true;if(kind==='disposed')car.disposed=true;if(kind==='out')car.driverOut=true;if(kind==='leaving')member.medics[0].state='leaving';if(kind==='foot')member.medics[0].state='foot';host.onCrewKilled=vi.fn();expect(host.crewShot(car,kind==='missing seat'?1:0,1000,22,true)).toBeUndefined();expect(host.onCrewKilled).not.toHaveBeenCalled();
});
test('only actual seated emergency crew are bullet targets and dead passengers are removed from the target list',()=>{
 const {car,member,host}=fixture();expect(host.crewSeats().map((p:any)=>p.seat)).toEqual([0,2]);member.medics[1].state='foot';expect(host.crewSeats().map((p:any)=>p.seat)).toEqual([0]);member.medics[1].state='seated';host.crewShot(car,2,25,22,true);expect(host.crewSeats().map((p:any)=>p.seat)).toEqual([0]);
});
test('medic armour and the exact-one boundary are applied before forced death',()=>{
 const {car,member,host}=fixture(),v=host.vitals(member,0);v.health=36;v.armour=20;expect(host.crewShot(car,0,25)).toBe('hit');expect(v).toMatchObject({health:21,armour:0});v.health=36;expect(host.crewShot(car,0,25)).toBe('hit');expect(v.health).toBe(1);v.health=35.5;expect(host.crewShot(car,0,25)).toBe('killed');expect(v.health).toBe(0);
});
test('a dead driver stops the fire engine cannon',()=>{
 const {car,member,host}=fixture('fireman');member.mission='cannon';member.fire={active:true};expect(host.cannons()).toHaveLength(1);host.crewShot(car,0,25,22,true);expect(host.cannons()).toEqual([]);
});
test('a moving driver holds the dead seat instead of taking an exit that the car cannot support',()=>{
 const {car,member,host}=fixture();car.car.body.linvel=()=>({x:100,y:0,z:0});host.onCrewDiesOut=vi.fn();host.crewShot(car,0,25,22,true);host.seconds=9;host.stepDeadDriver(member);expect(host.onCrewDiesOut).not.toHaveBeenCalled();expect(member.driverDead).toBe(true);expect(host.vitals(member,0).dead).toBe(true);expect(car.driverOut).toBe(false);expect(host.crewSeats().map((p:any)=>p.seat)).toEqual([2]);
});
test('a wounded fireman passenger description preserves live and counted-dead vitals',()=>{
 const {car,host}=fixture('fireman');host.crewShot(car,1,25);expect(host.frontPassengerOf(car)).toMatchObject({vitals:{health:80,armour:0},dead:false,deathAccounted:false});host.crewShot(car,1,25,22,true);expect(host.frontPassengerOf(car)).toMatchObject({vitals:{health:0,armour:0},dead:true,deathAccounted:true});
});
test('an exiting medic supplies current seat vitals to the actual foot-body bridge',async()=>{
 const {car,member,host}=fixture(),m=member.medics[1];host.crewShot(car,2,25);host.doorPoint=()=>({x:0,y:0,z:0});car.worldPoint=(p:any)=>p;car.heading=()=>0;host.sim={world:{castRay:()=>null}};host.crowd={spawnCrew:vi.fn(async()=>false)};await host.finishExit(member,m);expect(host.crowd.spawnCrew.mock.calls[0][4]).toMatchObject({health:65,armour:0});
});
test('ambulance ignition releases the driver’s accident and does not order a dead medic out',()=>{
 const {car,member,host}=fixture(),[driver,passenger]=member.medics;
 const accident={ped:{id:3},treated:true,revived:false};
 driver.accident=member.accident=accident;
 host.vitals(member,passenger.seat).health=0;
 host.driving.clear=vi.fn();host.beginExit=vi.fn();
 host.vehicleOnFire(car);host.vehicleOnFire(car);
 expect(accident.treated).toBe(false);expect(member.accident).toBeUndefined();
 expect(host.driving.clear).toHaveBeenCalledExactlyOnceWith(car);
 expect(host.beginExit).toHaveBeenCalledExactlyOnceWith(member,driver);
 expect(passenger.fleeFire).toBeUndefined();
});
test('ambulance ignition does not interrupt the partner already treating a casualty',()=>{
 const {car,member,host}=fixture(),[driver,partner]=member.medics;
 const accident={ped:{id:3},treated:true,revived:false};
 Object.assign(partner,{state:'foot',task:'treat',accident});
 host.driving.clear=vi.fn();host.beginExit=vi.fn();
 host.vehicleOnFire(car);
 expect(host.beginExit).toHaveBeenCalledExactlyOnceWith(member,driver);
 expect(partner).toMatchObject({state:'foot',task:'treat',accident:{treated:true}});
});
test('a medic already climbing in returns to the door if the ambulance ignites',()=>{
 const {car,member,host}=fixture(),medic=member.medics[0];
 car.onFire=true;
 Object.assign(medic,{state:'entering',clip:{phase:'getIn',time:0,animation:{duration:1}}});
 host.finishExit=vi.fn();
 host.stepMedic(member,medic,1/60);
 expect(host.finishExit).toHaveBeenCalledExactlyOnceWith(member,medic);
 expect(medic.fleeFire).toBeUndefined();
});
test('a burning fire engine stops its cannon as soon as the living driver starts to leave',()=>{
 const {car,member,host}=fixture('fireman');
 Object.assign(member,{mission:'cannon',fire:{active:true},passenger:'gone'});
 host.driving.clear=vi.fn();host.clips={slot:()=>({key:'getout',clip:{duration:1}})};
 expect(host.cannons()).toHaveLength(1);
 host.vehicleOnFire(car);
 expect(host.cannons()).toEqual([]);
 expect(host.driving.clear).toHaveBeenCalledExactlyOnceWith(car);
 expect(car.siren).toBe(false);
 expect(member.passenger).toBe('gone');
});
test.each(['dead driver','player driving'])('fire engine ignition leaves control alone with %s',mode=>{
 const {car,member,host}=fixture('fireman');
 if(mode==='player driving')car.occupied=true;
 else host.crewShot(car,0,25,22,true);
 const controls={throttle:1};car.autopilot=controls;
 host.driving.clear=vi.fn();host.beginTruckExit=vi.fn();
 host.vehicleOnFire(car);
 expect(host.beginTruckExit).toHaveBeenCalledExactlyOnceWith(member,1,true);
 expect(host.driving.clear).not.toHaveBeenCalled();
 expect(car.autopilot).toBe(controls);
});
test('without door clips the firefighters emerge on opposite sides of the cab',async()=>{
 const {car,member,host}=fixture('fireman');
 car.assets={collision:{bounds:{min:[-1.4],max:[1.4]}}};
 car.seat=()=>({x:0,y:1.2,z:1.6});car.worldPoint=(p:any)=>p;car.heading=()=>0;
 host.doorPoint=()=>undefined;host.sim={world:{castRay:()=>null}};
 host.crowd={spawnCrew:vi.fn(async()=>false)};
 await host.finishTruckExit(member,0,true);
 await host.finishTruckExit(member,1,true);
 expect(host.crowd.spawnCrew.mock.calls.map(([,feet,,crew]:any[])=>[feet.x,feet.z,crew.fleeFire])).toEqual([[-2,1.6,true],[2,1.6,true]]);
});
test('a returning medic copies foot wounds before its entry task and clears stale seat death accounting',()=>{
 const {car,member,host}=fixture(),m=member.medics[0],v=host.vitals(member,0);v.accounted=true;v.dead=true;m.state='foot';m.id=9;m.task='return';m.best=Infinity;m.stall=0;host.doorPoint=()=>({x:0,y:0,z:0});car.worldPoint=(p:any)=>p;host.crowd={crewState:()=>({position:{x:0,y:0,z:0},health:63,armour:17,alive:true,down:false,busy:false}),board:vi.fn(()=>true)};host.enterPhase=vi.fn();host.stepMedic(member,m,1/60);expect(v).toMatchObject({health:63,armour:17,dead:false,accounted:false});expect(host.enterPhase).toHaveBeenCalledWith(member,m,'align');
});
test('the foot crew state exposes actual health and armour',()=>{
 const p:any={id:9,health:63,armour:17,down:0,actor:{player:{position:{x:0,y:0,z:0}}}},host:any=Object.assign(Object.create(WorldPedestrians.prototype),{people:[p]});expect(host.crewState(9)).toMatchObject({health:63,armour:17,alive:true,down:false});
});
test.each([false,true])('an emergency walker restores vitals and remembers only a live ambulance (removed during load: %s)',async removed=>{
 const ped:any={id:9,health:100,armour:0},car={disposed:false},crew={unit:{},seat:2,car};
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{
  disposed:false,people:[ped],nearestNode:()=>({}),createPed:()=>ped,
  catalog:{character:async()=>({}),characterSpeeds:async()=>({walk:1,run:2,sprint:3}),characterStats:async()=>({attack:1,defend:1})},
 });
 const exit=host.spawnCrew('laemt1',{x:0,y:0,z:0},0,crew,{health:63,armour:17});
 car.disposed=removed;
 expect(await exit).toBe(9);
 expect(ped).toMatchObject({health:63,armour:17});
 if(removed)host.releaseCrew(crew.unit);
 expect(ped.crew).toBe(removed?undefined:crew);
 expect(ped.lastVehicle).toBe(removed?undefined:car);
});
test.each(['medic','fireman'] as const)('the %s death controller relinquishes the car once CJ takes it',kind=>{
 const {car,member,host}=fixture(kind);host.crewShot(car,0,25,22,true);car.occupied=true;member.taken=true;const controls={throttle:1};car.autopilot=controls;if(kind==='medic')host.stepUnit(member,1/60);else host.stepTruck(member,1/60);expect(car.autopilot).toBe(controls);
});
test.each(['medic','fireman'] as const)('dragging a dying %s driver out cancels the later death-exit body',kind=>{
 const {car,member,host}=fixture(kind);host.onCrewDiesOut=vi.fn();host.crewShot(car,0,25,22,true);car.driverOut=true;host.seconds=8;if(kind==='medic')host.stepUnit(member,1/60);else host.stepTruck(member,1/60);host.seconds=10;if(kind==='medic')host.stepUnit(member,1/60);else host.stepTruck(member,1/60);expect(host.onCrewDiesOut).not.toHaveBeenCalled();expect(member.driverDying).toBeUndefined();expect(host.driverOf(car)).toMatchObject({dead:true,deathAccounted:true});
});

test.each([
 {initial:100,hits:[39,1],remaining:60},
 {initial:11,hits:[1],remaining:10},
])('ordinary damage interrupts CPR at $remaining HP, not before',({initial,hits,remaining})=>{
 const order={kind:'playAnim',clip:'cpr',cprInitialHealth:initial};
 const ped={health:initial,armour:0,defendMult:1,order,collider:{handle:1},actor:{player:{position:{x:0,y:0,z:0}}},
  view:{reactionName:'cpr',clearReaction:vi.fn()}};
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[ped],noteEvent:vi.fn(),hitPiece:()=>0,damageReaction:vi.fn(),applyReaction:vi.fn(),damageResponse:()=>true,defaultOrder:()=>undefined,
 });
 for(const hit of hits.slice(0,-1)){
  expect(host.damageCollider(1,hit,{x:1,z:0},'bullet',{weapon:22})).toBeTruthy();
  expect(ped.order).toBe(order);expect(host.applyReaction).not.toHaveBeenCalled();
 }
 expect(host.damageCollider(1,hits.at(-1),{x:1,z:0},'bullet',{weapon:22})).toBeTruthy();
 expect(ped.health).toBe(remaining);expect(ped.order).toBeUndefined();
 expect(ped.view.clearReaction).toHaveBeenCalledOnce();
 expect(host.applyReaction).toHaveBeenCalledOnce();
});

test('interrupted CPR releases the current casualty before taking a different call',()=>{
 const position={x:0,y:0,z:0},casualties=[1,2].map(id=>({
  id,mission:false,allowMedics:true,headless:false,submerged:()=>false,position:()=>({x:id,y:0,z:0}),
 }));
 const accidents=new NativeAccidentManager<(typeof casualties)[number]>();
 for(const casualty of casualties)accidents.report(casualty);
 const [first,second]=casualties.map(c=>accidents.of(c)!);
 first.treated=true;
 const medic={state:'foot',task:'treat',treatmentPhase:'cpr',id:3,time:0,accident:first};
 const host=Object.assign(Object.create(WorldEmergency.prototype),{
  accidents,deadNow:new Map(),crowd:{crewState:()=>({position,alive:true,busy:false}),orders:vi.fn()},
 });
 host.stepMedic({car:{}},medic,1/60);
 expect(first.treated).toBe(false);expect(first.revived).toBe(false);
 expect(second.treated).toBe(true);expect(medic.accident).toBe(second);
});

test.each(['medic','fireman'] as const)('an unqueried %s driver stays scannable while dying, then passes the same seat to corpse creation',kind=>{
 const {car,member,host}=fixture(kind);
 const [driver,passenger]=host.scanSeats();
 expect(driver).toMatchObject({seat:0,dead:false});
 expect(passenger.seat).toBe(kind==='medic'?2:1);
 host.onSeatVehicleEvent=vi.fn();
 host.onCrewDiesOut=vi.fn(()=>host.driverOf(car).populationSeat);
 host.crewShot(car,0,10,22,true);
 expect(host.onSeatVehicleEvent).not.toHaveBeenCalled();
 expect(driver.health).toBe(0);
 expect(driver.dead).toBe(false);
 expect([...host.scanSeats()][0]).toBe(driver);
 host.seconds+=2;host.stepDeadDriver(member);
 expect(host.onCrewDiesOut.mock.results[0].value).toBe(driver);
 expect(driver.dead).toBe(true);
 expect(driver.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([passenger]);
 if(kind==='fireman'){
  expect(host.frontPassengerOf(car).populationSeat).toBe(passenger);
  host.dragPassenger(car);
 }else host.drop(0);
 expect(passenger.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([]);
});

test.each([false,true])('an ambulance partner returns to the rear door after a foot transfer (script reference %s)',async scripted=>{
 const {car,member,host}=fixture(),point={x:1,y:1,z:1};
 const [driver,out]=host.scanSeats();
 expect(host.scriptDriverInSeat(car)).toBe(driver);
 expect(host.driverOf(car).populationSeat).toBe(driver);
 car.worldPoint=()=>point;car.heading=()=>0;
 let incoming;
 const partner=member.medics[1];
 Object.assign(host,{doorPoint:()=>point,sim:{world:{castRay:()=>null}},clips:{slot:()=>({clip:{},key:'door'})},onCrewSeated:vi.fn(),
  crowd:{spawnCrew:vi.fn(async()=>false),crewState:()=>({alive:true,position:point,health:58,armour:11}),
   board:(_id:number,seat:(scanOnly:boolean)=>object)=>{incoming=seat(!scripted);return true;}}});
 partner.state='leaving';
 expect([...host.scanSeats()][1]).toBe(out);
 await host.finishExit(member,partner);
 expect(host.crowd.spawnCrew.mock.calls[0][5]).toBe(out);
 expect(out.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([driver]);
 Object.assign(partner,{state:'foot',task:'return',id:5,best:Infinity,stall:0});
 host.stepMedic(member,partner,.1);
 expect(partner.state).toBe('entering');
 expect(incoming).toMatchObject({seat:2,health:58,armour:11});
 expect([...host.scanSeats()][1]).toBe(incoming);
 expect(host.scriptPassengerInSeat(car,1)).toBeUndefined();
 host.afterEntryPhase(member,partner,'closeInside');
 expect(host.scriptPassengerInSeat(car,1,true)).toBe(incoming);
 if(scripted)expect(host.onCrewSeated).toHaveBeenCalledExactlyOnceWith(incoming);
 else expect(host.onCrewSeated).not.toHaveBeenCalled();
 out.remove();
 expect([...host.scanSeats()][1]).toBe(incoming);
});

test('taking an ambulance clears an interrupted driver entry and preserves the partner through the delayed exit',()=>{
 const {car,member,host}=fixture();
 Object.assign(host,{random:()=>0,doorPoint:()=>undefined,sim:{world:{castRay:()=>null}},
  clips:{slot:()=>({key:'getout',clip:{duration:.5}})},crowd:{spawnCrew:vi.fn(async()=>false),release:vi.fn()}});
 Object.assign(car,{heading:()=>0,animatePedDoor:vi.fn(),doorMissing:()=>false,doors:{4:{closed:false}},setDoorOpen:vi.fn()});
 const [d,m]=member.medics;
 d.state='entering';
 const [driver,partner]=host.scanSeats();
 car.occupied=true;
 host.crewLeave(car);
 expect(driver.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([partner]);
 expect(m.clip.wait).toBeCloseTo(.3);
 expect(host.scriptPassengerInSeat(car,1,true)).toBe(partner);
 expect(partner.exiting).toBe(true);
 host.stepUnit(member,.31);host.stepUnit(member,.49);
 expect(host.crowd.spawnCrew).not.toHaveBeenCalled();
 expect(partner.exists()).toBe(true);
 expect([...host.scanSeats()][0]).toBe(partner);
 host.stepUnit(member,.02);
 expect(car.setDoorOpen).toHaveBeenCalledExactlyOnceWith(4);
 expect(host.crowd.spawnCrew.mock.calls[0][5]).toBe(partner);
 expect(partner.exists()).toBe(false);
 expect(partner.exiting).toBe(false);
 expect(host.scriptPassengerInSeat(car,1)).toBeUndefined();
 expect([...host.scanSeats()]).toEqual([]);
});

for(const kind of ['medic','fireman'] as const){
 const seat=kind==='medic'?2:1,index=seat-1;
 test(`${kind} passenger lookup keeps its scan identity and only an explicit query activates damage and fire events`,()=>{
  const {host,car,member}=fixture(kind);
  host.onSeatVehicleEvent=vi.fn();host.onCrewSeated=vi.fn();
  host.driving.clear=vi.fn();host.clips={slot:()=>({key:'getout',clip:{duration:.5}})};
  expect(host.scriptPassengerInSeat(car,-1)).toBeUndefined();
  expect(host.scriptPassengerInSeat(car,1-index)).toBeUndefined();
  const passenger=host.scriptPassengerInSeat(car,index,true);
  expect(passenger.seat).toBe(seat);
  expect([...host.scanSeats()][1]).toBe(passenger);
  expect(host.crewShot(car,seat,10)).toBe('hit');
  expect(host.onSeatVehicleEvent).not.toHaveBeenCalled();
  expect(host.scriptPassengerInSeat(car,index)).toBe(passenger);
  expect(member.passengerEntry).toBeFalsy();
  expect(passenger.exiting).toBe(false);
  expect(host.crewShot(car,seat,10)).toBe('hit');
  host.vehicleOnFire(car);host.vehicleOnFire(car);
  expect(host.onSeatVehicleEvent.mock.calls).toEqual([[passenger,EVENT.damage],[passenger,EVENT.vehicleOnFire]]);
  expect(host.onCrewSeated).not.toHaveBeenCalled();
  expect(host.scriptPassengerInSeat(car,index,true)).toBe(passenger);
  expect(passenger.exiting).toBe(true);
  passenger.remove();
  expect(passenger.exiting).toBe(false);
  expect(passenger.exists()).toBe(false);
  expect(host.scriptPassengerInSeat(car,index)).toBeUndefined();
 });
 test.each([false,true])(`a ${kind} group passenger is exempt from fire independently of the driver (terminal %s)`,terminal=>{
  const {host,car}=fixture(kind);
  const passenger=host.scriptPassengerInSeat(car,index),driver=host.scriptDriverInSeat(car);
  host.isSeatedGroupFollower=(ref:object)=>ref===passenger;
  host.onSeatVehicleEvent=vi.fn();host.driving.clear=vi.fn();
  host.clips={slot:()=>({key:'getout',clip:{duration:.5}})};
  car.health=terminal?0:200;car.canStepOut=()=>true;
  host.vehicleOnFire(car);
  expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(driver,EVENT.vehicleOnFire);
  expect(passenger.health).toBe(100);
  expect(passenger.exiting).toBe(false);
  expect(host.scriptPassengerInSeat(car,index)).toBe(passenger);
 });
 test.each(['wreck','terminal fire'])(`a borrowed ${kind} passenger forced to die in the car retains its physical seat after %s`,cause=>{
  const {host,car,member}=fixture(kind);
  const passenger=host.scriptPassengerInSeat(car,index);
  car.occupied=true;car.canStepOut=()=>true;
  host.isSeatForcedToDieInCar=(ref:object)=>ref===passenger;
  host.onSeatVehicleEvent=vi.fn();host.onWreckOccupant=vi.fn();
  host.beginExit=vi.fn();host.beginTruckExit=vi.fn();
  if(cause==='wreck'){
   car.wrecked=true;host.vehicleDied(member);host.stepWreckDeath(member);
   expect(host.onWreckOccupant).toHaveBeenCalledExactlyOnceWith(member.model,passenger.pedType,passenger);
   expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(passenger,EVENT.vehicleDied);
  }else{
   car.health=0;host.vehicleOnFire(car);
   expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(passenger,EVENT.vehicleOnFire);
  }
  expect(host.beginExit).not.toHaveBeenCalled();expect(host.beginTruckExit).not.toHaveBeenCalled();
  expect(passenger).toMatchObject({health:0,dead:true,exiting:false});
  expect(passenger.exists()).toBe(true);
  expect(host.scriptPassengerInSeat(car,index)).toBe(passenger);
 });
}

test('a rear passenger and a fireman retain their seat reference through a wreck and a delayed corpse exit',()=>{
 for(const kind of ['medic','fireman'] as const){
  const {car,member,host}=fixture(kind);
  Object.assign(host,{doorPoint:()=>undefined,sim:{world:{castRay:()=>null}},clips:{slot:()=>({key:'getout',clip:{duration:.5}})},onSeatDiesAfterExit:vi.fn(),onWreckOccupant:vi.fn()});
  Object.assign(car,{heading:()=>0,canStepOut:()=>true,animatePedDoor:vi.fn(),worldPoint:()=>({x:1,y:2,z:3}),seat:()=>undefined,assets:{collision:{bounds:{min:[-1],max:[1]}}}});
  const [,passenger]=host.scanSeats();
  car.wrecked=true;host.vehicleDied(member);
  expect(passenger.dead).toBe(true);
  expect(host.onWreckOccupant.mock.calls.every((args:unknown[])=>args[2]===undefined)).toBe(true);
  const step=()=>kind==='medic'?host.stepUnit(member,.51):host.stepTruck(member,.51);
  step();expect([...host.scanSeats()][1]).toBe(passenger);
  step();expect(host.onSeatDiesAfterExit.mock.calls[1][4]).toBe(passenger);
  expect(passenger.exists()).toBe(false);
  expect([...host.scanSeats()]).toEqual([]);
 }
});

test.each(['medic','fireman'] as const)('a %s unit culling its own car retires only that crew when fleet removal calls back',kind=>{
 const {car,host}=fixture(kind),next=fixture(kind);
 const list=kind==='medic'?host.units:host.trucks;
 list.push(next.member);
 const [driver,partner,other]=host.scanSeats();
 car.car.body.translation=()=>({x:300,y:0,z:0});
 host.sim={player:{position:{x:0,y:0,z:0}}};host.canSpawn=()=>true;
 host.fleet={removeTrafficCar:vi.fn((vehicle:object)=>host.forgetVehicle(vehicle))};
 host.cull();
 expect(host.fleet.removeTrafficCar).toHaveBeenCalledExactlyOnceWith(car);
 expect(host.driving.forget).toHaveBeenCalledExactlyOnceWith(car);
 expect(driver.exists()).toBe(false);expect(partner.exists()).toBe(false);
 expect(other.exists()).toBe(true);expect(list).toEqual([next.member]);
});

test('a medic finishing a streamed exit after vehicle removal is released without reclaiming a casualty',async()=>{
 const {car,member,host}=fixture(),driver=member.medics[0];
 const accident={ped:{id:5},treated:true,revived:false};
 driver.accident=member.accident=accident;
 const [seat,passenger]=host.scanSeats();
 const walkers=new Set<number>();
 host.crowd={
  release:vi.fn(()=>walkers.clear()),
  spawnCrew:async()=>{await Promise.resolve();walkers.add(7);return 7;},
  orders:vi.fn(),
 };
 const exit=host.finishExit(member,driver,{position:{x:0,y:0,z:0},heading:0});
 host.forgetVehicle(car);
 expect(host.covers(car)).toBe(false);
 expect(seat.exists()).toBe(false);expect(passenger.exists()).toBe(false);
 expect(accident.treated).toBe(false);
 await exit;
 expect(walkers.size).toBe(0);
 expect(driver.state).toBe('gone');
 expect(host.crowd.orders).not.toHaveBeenCalled();
});
