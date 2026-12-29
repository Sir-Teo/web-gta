import {expect,test,vi} from 'vitest';
import {GangDriveBy} from '../src/simulation/GangDriveBy';
import {EVENT,TASK} from '../src/ped/nativeDecisionMaker';

function fixture(gang=0){
 const model=['BALLAS1','FAM1','LSV1'][gang],car:any={wrecked:false,occupied:false,driverOut:false};
 const unit:any={car,gang,driver:model,shooter:{model,gunState:{active:true}},driverHealth:5000,shooterHealth:5000,seconds:7};
 const killed=vi.fn((_car,seat,_gang,_creator)=>{expect(seat?unit.shooterHealth:unit.driverHealth).toBe(0);expect(unit.deathAccounted[seat]).toBe(true);if(seat)expect(unit.shooter.gunState.active).toBe(false);});
 const host:any=Object.assign(Object.create(GangDriveBy.prototype),{units:[unit],onCrewKilled:killed});return {car,unit,host,killed};
}
test.each([0,1,2])('gang %s occupants report their gang and creator once, including forced death above the old 1000 amount',gang=>{
 for(const creator of ['ped','vehicle','remote'])for(const seat of [0,1]){
  const {car,unit,host,killed}=fixture(gang),ref={car,seat:0};unit.scriptDriver=ref;host.onSeatVehicleEvent=vi.fn();
  expect(host.crewShot(car,seat,25,false,creator)).toBe('hit');expect(killed).not.toHaveBeenCalled();
  expect(host.crewShot(car,seat,25,true,creator)).toBe('killed');expect(killed).toHaveBeenCalledExactlyOnceWith(car,seat,gang,creator);
  host.crewShot(car,seat,1000,true,creator);host.crewShot(car,seat,1000,true,creator);expect(killed).toHaveBeenCalledOnce();
  expect(host.onSeatVehicleEvent.mock.calls).toEqual(seat?[]:[[ref,EVENT.damage],[ref,EVENT.damage]]);
  expect(seat?host.frontPassengerOf(car):host.driverOf(car)).toMatchObject({dead:true,deathAccounted:true});
 }
});
test.each(['occupied','wrecked','invalid seat','dead driver','gone shooter','zero health'])('a %s entry reports no new gang kill',kind=>{
 const {car,unit,host,killed}=fixture();let seat=0;if(kind==='occupied')car.occupied=true;if(kind==='wrecked')car.wrecked=true;if(kind==='invalid seat')seat=2;if(kind==='dead driver')unit.driverDead=true;if(kind==='gone shooter'){seat=1;unit.shooterGone=true;}if(kind==='zero health')unit.driverHealth=0;
 host.crewShot(car,seat,25,true,'ped');expect(killed).not.toHaveBeenCalled();
});

test.each([0,1])('a zero-health gang member in seat %i is excluded before the dead pose begins',seat=>{
 const {car,unit,host}=fixture();
 car.seat=()=>({x:0,y:0,z:1});
 unit[seat===0?'driverHealth':'shooterHealth']=0;
 expect((host as GangDriveBy).crewSeats().map(c=>c.seat)).toEqual([1-seat]);
 expect([...host.scanSeats()]).toHaveLength(2);
});

test('a fatally shot gang driver stops taking bullet hits while coasting in the same seat',()=>{
 const {car,unit,host,killed}=fixture();
 car.seat=()=>({x:0,y:0,z:1});car.canStepOut=()=>true;
 const [driver,shooter]=host.scanSeats();
 const targets=()=>(host as GangDriveBy).crewSeats().map(c=>c.seat);
 expect(targets()).toEqual([0,1]);
 expect(host.crewShot(car,0,25,true,'ped')).toBe('killed');
 expect(targets()).toEqual([1]);
 expect(driver.health).toBe(0);
 const at=unit.driverDying.at;
 unit.seconds=at+1.999;host.finishDriverDeath(unit);
 expect(driver.dead).toBe(false);expect(car.driverOut).toBe(false);
 expect([...host.scanSeats()]).toEqual([driver,shooter]);
 unit.seconds=at+2;host.finishDriverDeath(unit);
 expect(driver.dead).toBe(true);expect(car.driverOut).toBe(true);
 expect([...host.scanSeats()]).toEqual([shooter]);
 expect(targets()).toEqual([1]);
 expect(killed).toHaveBeenCalledExactlyOnceWith(car,0,0,'ped');
});

test('drive-by scans retain the original shooter for bullet attribution and share driver identity only on request',()=>{
 const {car,unit,host}=fixture(1);
 const [driver,shooter]=host.scanSeats();
 expect(shooter).toMatchObject({seat:1,model:'FAM1',weapon:28,pedType:'GANG2',dead:false});
 expect(host.driverOf(car).populationSeat).toBe(driver);
 expect(host.frontPassengerOf(car).populationSeat).toBe(shooter);
 host.onSeatVehicleEvent=vi.fn();
 host.crewShot(car,0,10);
 expect(driver.health).toBe(4990);
 expect(host.onSeatVehicleEvent).not.toHaveBeenCalled();
 expect(host.scriptDriverInSeat(car)).toBe(driver);
 host.crewShot(car,0,10,true);
 expect(driver.dead).toBe(false);
 expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(driver,EVENT.damage);
 const leaving=host.crewLeave(car);
 expect(leaving.populationSeat).toBe(shooter);
 expect(leaving.damageSource).toBe(unit.shooter);
 expect(shooter.exists()).toBe(false);
 expect([...host.scanSeats()]).toEqual([driver]);
 host.drop(0);
 expect(driver.exists()).toBe(false);
});

test('a drive-by wreck keeps dead crew in the scanner through the start of a corpse exit',()=>{
 const {car,unit,host}=fixture();
 const [driver,shooter]=host.scanSeats();
 car.wrecked=true;car.canStepOut=()=>true;
 host.vehicleDied(unit);
 expect(driver.dead).toBe(true);expect(shooter.dead).toBe(true);
 expect([...host.scanSeats()]).toEqual([driver,shooter]);
 host.onCrewExit=vi.fn(()=>true);
 host.stepWreckDeath(unit);
 expect(host.onCrewExit.mock.calls[0][2].populationSeat).toBe(shooter);
 expect(host.onCrewExit.mock.calls[1][2].populationSeat).toBe(driver);
 expect([...host.scanSeats()]).toEqual([]);
});

test('the drive-by passenger acquires events only on lookup and respects forced death in a wreck',()=>{
 const {car,unit,host}=fixture();
 const [,shooter]=host.scanSeats();
 host.onSeatVehicleEvent=vi.fn();
 expect(host.scriptPassengerInSeat(car,0,true)).toBe(shooter);
 expect(host.scriptPassengerInSeat(car,1)).toBeUndefined();
 host.crewShot(car,1,10);
 expect(host.onSeatVehicleEvent).not.toHaveBeenCalled();
 expect(host.scriptPassengerInSeat(car,0)).toBe(shooter);
 host.crewShot(car,1,10);
 expect(shooter.health).toBe(4980);
 expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(shooter,EVENT.damage);
 host.isSeatForcedToDieInCar=(seat:unknown)=>seat===shooter;
 car.wrecked=true;car.canStepOut=()=>true;
 host.onCrewExit=vi.fn(()=>true);
 host.vehicleDied(unit);
 host.stepWreckDeath(unit);
 expect(host.onSeatVehicleEvent).toHaveBeenLastCalledWith(shooter,EVENT.vehicleDied);
 expect(host.onCrewExit).toHaveBeenCalledTimes(1);
 expect(host.onCrewExit.mock.calls[0][1]).toBe(0);
 expect(host.scriptPassengerInSeat(car,0)).toBe(shooter);
 expect(shooter.dead).toBe(true);
 shooter.remove();
 expect(host.scriptPassengerInSeat(car,0)).toBeUndefined();
});

test('gang members can register a fire without an evacuation task while an exempt rider ignores it',()=>{
 const {car,host,unit}=fixture();
 const driver=unit.scriptDriver={car,seat:0},passenger=unit.shooterSeat={car,seat:1};
 unit.scriptShooter=true;
 host.fireTask=(seat:unknown)=>seat===passenger?undefined:TASK.none;
 host.onSeatVehicleEvent=vi.fn();host.onCrewExit=vi.fn();
 host.vehicleOnFire(car);
 expect(host.onSeatVehicleEvent).toHaveBeenCalledExactlyOnceWith(driver,EVENT.vehicleOnFire);
 expect(host.onCrewExit).not.toHaveBeenCalled();
});
