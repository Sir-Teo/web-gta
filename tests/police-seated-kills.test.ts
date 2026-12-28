import {expect,test,vi} from 'vitest';
import {WorldPolice} from '../src/simulation/WorldPolice';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {EVENT} from '../src/ped/nativeDecisionMaker';

function fixture(){
 const car:any={wrecked:false,occupied:false},unit:any={car,member:{model:'fbi'},seatHealth:[100,100],seatArmour:[100,100],seats:[true,true],leaving:[],entering:[],deadSeats:[false,false],seconds:7,siren:true};
 const killed=vi.fn((_car,_seat,_creator)=>{expect(unit.seatHealth[_seat]).toBe(0);expect(unit.deathAccounted[_seat]).toBe(true);});
 const host:any=Object.assign(Object.create(WorldPolice.prototype),{units:[unit],onCrewKilled:killed});return {car,unit,host,killed};
}
test('a living cop transferring to a seat is counted at the door within a strict 3D radius',()=>{
 const {car,unit,host}=fixture();
 const door={x:0,y:3,z:0},point={x:0,y:0,z:0};
 Object.assign(car,{car:{body:{isValid:()=>true}},driverOut:true,worldPoint:(p:object)=>p});
 Object.assign(host,{doorPoint:()=>door,fleet:{cars:[],bikes:[],planes:[]}});
 unit.seats=[false,false];
 unit.entering=[{seat:0}];
 expect(host.presence(point,3)).toBe(0);
 expect(host.presence(point,3.01)).toBe(1);
 unit.deadSeats[0]=true;
 expect(host.presence(point,3.01)).toBe(0);
});
test.each(['ped','vehicle','remote'] as const)('a %s fatal hit reports a seated cop once, with its creator and retained corpse state',creator=>{
 for(const seat of [0,1]){
  const {car,unit,host,killed}=fixture(),ref={car,seat};unit.scriptSeats=new Map([[seat,ref]]);
  host.onSeatVehicleEvent=vi.fn();
  expect(host.crewShot(car,seat,25,22,false,creator)).toBe('hit');expect(killed).not.toHaveBeenCalled();
  expect(host.crewShot(car,seat,25,22,true,creator)).toBe('killed');expect(unit.seatArmour[seat]).toBe(50);expect(killed).toHaveBeenCalledExactlyOnceWith(car,seat,creator);
  host.crewShot(car,seat,1000,22,true,creator);host.crewShot(car,seat,1000,22,true,creator);expect(killed).toHaveBeenCalledOnce();expect(unit.seatArmour[seat]).toBe(50);
  expect(host.onSeatVehicleEvent.mock.calls).toEqual([[ref,EVENT.damage],[ref,EVENT.damage]]);
  const description=seat?host.frontPassengerOf(car):host.driverOf(car);expect(description).toMatchObject({dead:true,deathAccounted:true,officer:{vitals:{health:0,armour:50}}});
 }
});
test.each(['occupied','wrecked','dead seat','zero health'])('a %s entry does not report a new police kill',kind=>{
 const {car,unit,host,killed}=fixture();if(kind==='occupied')car.occupied=true;if(kind==='wrecked')car.wrecked=true;if(kind==='dead seat')unit.deadSeats[0]=true;if(kind==='zero health')unit.seatHealth[0]=0;
 host.crewShot(car,0,1000,22,true,'ped');expect(killed).not.toHaveBeenCalled();expect(unit.seatArmour[0]).toBe(100);
});
test('a fatally shot driver coasts in the same seat but leaves the bullet and lock candidate list',()=>{
 const {car,unit,host,killed}=fixture();
 Object.assign(car,{car:{body:{handle:3},nativeFramePosition:()=>({x:.45,y:.2,z:.3})},animGroup:{id:0}});
 const seats=()=>host.crewSeats(3).map((s:{seat:number})=>s.seat);
 const driver=host.scriptDriverInSeat(car);
 expect(seats()).toEqual([0,1]);
 expect(host.crewShot(car,0,25,22,true)).toBe('killed');
 for(const seconds of [7,8.999]){
  unit.seconds=seconds;
  expect(unit.driverDying.at).toBe(7);
  expect(host.scriptDriverInSeat(car)).toBe(driver);
  expect(driver).toMatchObject({health:0,dead:false});
  expect(seats()).toEqual([1]);
 }
 expect(killed).toHaveBeenCalledOnce();
 driver.health=100;
 expect(seats()).toEqual([0,1]);
});
test.each(['stopped','moving','forced','group follower'])('terminal ignition chooses the %s patrol response before a live exit',kind=>{
 const {car,unit,host,killed}=fixture();
 const driver={car,seat:0};unit.scriptSeats=new Map([[0,driver]]);
 car.health=0;car.canStepOut=()=>kind!=='moving';
 host.isSeatForcedToDieInCar=()=>kind==='forced';
 host.isSeatedGroupFollower=()=>kind==='group follower';
 host.onSeatVehicleEvent=vi.fn();host.beginExit=vi.fn();
 host.vehicleOnFire(car);
 expect(unit.seatHealth).toEqual([kind==='group follower'?100:0,0]);
 expect(unit.seatArmour).toEqual([100,100]);
 expect(unit.deadSeats).toEqual([kind==='forced',kind==='moving']);
 expect(unit.driverDying).toEqual(kind==='moving'?{at:7}:undefined);
 expect(host.onSeatVehicleEvent.mock.calls).toEqual(kind==='group follower'?[]:[[driver,EVENT.vehicleOnFire]]);
 expect(host.beginExit.mock.calls.map(([,seat]:unknown[])=>seat)).toEqual(kind==='stopped'?[0,1]:kind==='moving'?[]:[1]);
 expect(killed).not.toHaveBeenCalled();
});
test('a patrol explosion scorches only living crew still in the car',()=>{
 const {car,unit,host,killed}=fixture();
 host.units=[];host.addUnit(unit);
 const passenger=host.exposeSeat(unit,1);
 unit.leaving.push({seat:1,fire:true});
 car.wrecked=true;car.occupied=true;car.onBlowUp(false);
 expect(unit.seatHealth).toEqual([100,0]);
 expect(unit.deadSeats).toEqual([false,true]);
 expect(unit.scorchedSeats).toEqual(new Set([1]));
 expect(unit.leaving).toEqual([]);
 expect(passenger.health).toBe(0);
 expect(passenger.exists()).toBe(true);
 expect(car.driverDead).toBeUndefined();
 expect(killed).not.toHaveBeenCalled();
 host.dropUnit(0);
 expect(passenger.exists()).toBe(false);
});
test('a patrol explosion finalizes a previously killed driver without scorching or recrediting him',()=>{
 const {car,unit,host,killed}=fixture();
 host.units=[];host.addUnit(unit);
 host.crewShot(car,0,1000,22,true,'ped');
 expect(unit.driverDying).toBeDefined();
 car.wrecked=true;car.onBlowUp(true);
 expect(unit.driverDying).toBeUndefined();
 expect(unit.deadSeats).toEqual([true,true]);
 expect(unit.scorchedSeats).toEqual(new Set([1]));
 expect(killed).toHaveBeenCalledOnce();
});
test('a blast replaces a pending live exit and a stopped crew leaves to die under the same handles',()=>{
 const {car,unit,host,killed}=fixture();
 host.units=[];host.addUnit(unit);
 const passenger=host.exposeSeat(unit,1);
 unit.leaving.push({seat:1,fire:true});
 car.wrecked=true;car.canStepOut=()=>true;
 host.clips={slot:()=>({key:'getout',clip:{duration:1}})};
 car.onBlowUp(true);host.stepWreckDeath(unit,0);
 expect(unit.deadSeats).toEqual([false,false]);
 expect(unit.leaving).toMatchObject([{seat:0,fire:false,time:0},{seat:1,fire:false,time:0}]);
 expect(passenger.exists()).toBe(true);
 expect(passenger.health).toBe(0);
 expect(killed).not.toHaveBeenCalled();
});
test('a moving wreck keeps the passenger seated and checks the driver again after two seconds',()=>{
 const {car,unit,host}=fixture();
 host.units=[];host.addUnit(unit);
 car.wrecked=true;
 let stopped=false;
 car.canStepOut=()=>stopped;
 host.clips={slot:()=>({key:'getout',clip:{duration:1}})};
 car.onBlowUp(true);host.stepWreckDeath(unit,0);
 expect(unit.deadSeats).toEqual([false,true]);
 stopped=true;unit.seconds=8.999;
 host.stepWreckDeath(unit,1/60);
 expect(unit.leaving).toEqual([]);
 unit.seconds=9;host.stepWreckDeath(unit,1/60);
 expect(unit.leaving).toMatchObject([{seat:0,fire:false}]);
});
test.each([false,true])('body reconstruction retains armour and only new deaths take weapon damage (accounted=%s)',accounted=>{
 const ped:any={health:100,armour:0,money:50,collider:{handle:8}},damage=vi.fn(()=>{ped.health=0;}),restore=vi.fn((p:any)=>{p.health=0;});
 const host:any=Object.assign(Object.create(WorldPedestrians.prototype),{damageCollider:damage,restoreDeadScriptPed:restore,spawnFromCar:(...args:any[])=>{args[5](ped);return true;}});
 expect(host.spawnDead('fbi',{x:0,y:0,z:0},0,undefined,false,false,{armour:50,accounted})).toBe(true);
 expect(ped).toMatchObject({health:0,armour:50,money:0});expect(damage).toHaveBeenCalledTimes(accounted?0:1);expect(restore).toHaveBeenCalledTimes(accounted?1:0);
});

test('scanning cops keeps driver and passenger identity without script events, through damage and exit',()=>{
 const {car,unit,host}=fixture();
 Object.assign(unit.member,{weapon:22,accuracy:67});unit.shotgunSeat=1;
 host.onSeatVehicleEvent=vi.fn();
 const [driver,passenger]=host.scanSeats();
 expect(driver).toMatchObject({seat:0,weapon:22,accuracy:67,dead:false});
 expect(passenger).toMatchObject({seat:1,weapon:25,dead:false});
 expect(host.driverOf(car).populationSeat).toBe(driver);
 expect(host.frontPassengerOf(car).populationSeat).toBe(passenger);
 expect(host.crewShot(car,0,10)).toBe('hit');
 expect(driver.armour).toBe(90);
 expect(host.onSeatVehicleEvent).not.toHaveBeenCalled();
 expect(host.scriptDriverInSeat(car)).toBe(driver);
 expect(host.crewShot(car,0,10,22,true)).toBe('killed');
 expect(driver.health).toBe(0);expect(driver.dead).toBe(false);
 expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(driver,EVENT.damage);
 expect(host.crewShot(car,1,10,22,true)).toBe('killed');
 expect(passenger.dead).toBe(true);
 expect([...host.scanSeats()][1]).toBe(passenger);
 host.dragPassenger(car);
 expect(passenger.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([driver]);
 host.dropUnit(0);
 expect(driver.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([]);
});

test('an officer stays scannable through exit and returning door clips, with a new seat after a foot transfer',()=>{
 const {car,unit,host}=fixture(),point={x:1,y:1,z:1};
 Object.assign(car,{health:100,heading:()=>0,worldPoint:()=>point,car:{body:{translation:()=>point,rotation:()=>({w:1,x:0,y:0,z:0})}}});
 Object.assign(host,{doorPoint:()=>point,sim:{player:{health:100},world:{castRay:()=>null}},spawnOfficer:vi.fn(),clips:{slot:()=>({clip:{},key:'door'})}});
 const [,out]=host.scanSeats();
 unit.leaving.push({seat:1});
 expect([...host.scanSeats()][1]).toBe(out);
 expect(host.scriptPassengerInSeat(car,0,true)).toBe(out);
 expect(out.exiting).toBe(true);
 expect(host.scriptPassengerInSeat(car,1,true)).toBeUndefined();
 unit.leaving.pop();host.finishExit(unit,1);
 expect(host.spawnOfficer.mock.calls[0][8]).toBe(out);
 expect(out.exists()).toBe(false);
 expect([...host.scanSeats()]).toHaveLength(1);
 unit.returning=new Map([[7,{seat:1,time:0,best:Infinity,stall:0}]]);
 let incoming;
 host.crew={list:()=>[{id:7,seat:1,health:71,armour:9,position:point}],board:(_id:number,seat:(scanOnly:boolean)=>object)=>{incoming=seat(true);return true;}};
 host.recallCrew(unit,.1);
 expect(incoming).toMatchObject({seat:1,health:71,armour:9});
 expect(host.scriptPassengerInSeat(car,0,true)).toBeUndefined();
 expect(unit.scriptSeats).toBeUndefined();
 expect([...host.scanSeats()][1]).toBe(incoming);
 out.remove();
 expect([...host.scanSeats()][1]).toBe(incoming);
});
