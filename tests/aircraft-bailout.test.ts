import {expect,test,vi} from 'vitest';
import {AircraftBailout} from '../src/simulation/aircraftBailout';

const plane=(helicopter=false,seat=0)=>({
 helicopter,occupied:seat===0,playerPassengerSeat:seat,wrecked:false,disposed:false,exitAir:vi.fn(()=>'Parachute away' as const),
});
for(const helicopter of [true,false])for(const seat of [0,1]){
 const limit=helicopter?70:150;
 test(`same-seat warp cancels a pending jump without shortening the next one, helicopter=${helicopter}, seat=${seat}`,()=>{
  const exit=new AircraftBailout(),car=plane(helicopter,seat);
  exit.start(car,1000);
  exit.step(car,1033,false);
  exit.cancel();
  expect(exit.active).toBe(false);
  expect(exit.leaving(car)).toBe(false);
  exit.step(car,1001+limit,false);
  expect(car.exitAir).not.toHaveBeenCalled();
  exit.start(car,1200);
  exit.step(car,1200+limit,false);
  expect(car.exitAir).not.toHaveBeenCalled();
  expect(exit.step(car,1201+limit,false)).toBe(car);
  expect(car.exitAir).toHaveBeenCalledOnce();
 });
 test(`airborne exit, helicopter=${helicopter}, seat=${seat}, retains occupancy through ${limit} ms`,()=>{
  const exit=new AircraftBailout(),car=plane(helicopter,seat);
  expect(exit.leaving(car)).toBe(false);
  exit.start(car,1500);
  expect(exit.leaving(car)).toBe(true);
  exit.step(car,1533,false);
  exit.start(car,1550);
  exit.step(car,1500+limit,false);
  expect(car.exitAir).not.toHaveBeenCalled();
  expect(exit.step(car,1501+limit,false)).toBe(car);
  expect(exit.active).toBe(false);
  expect(exit.leaving(car)).toBe(false);
  exit.step(car,1900,false);
  expect(car.exitAir).toHaveBeenCalledTimes(1);
 });
}
test.each(['removed','death','seat','replaced','wreck','clock','disposed'])('interrupted airborne exit cannot eject the next rider (%s)',reason=>{
 const exit=new AircraftBailout(),car=plane(false,2);
 exit.start(car,500);
 if(reason==='seat')car.playerPassengerSeat=1;
 if(reason==='wreck')car.wrecked=true;
 if(reason==='disposed')car.disposed=true;
 exit.step(reason==='removed'?undefined:reason==='replaced'?plane():car,reason==='clock'?0:900,reason==='death');
 expect(exit.active).toBe(false);
 car.playerPassengerSeat=2;car.wrecked=false;car.disposed=false;
 exit.step(car,1100,false);
 expect(car.exitAir).not.toHaveBeenCalled();
});
