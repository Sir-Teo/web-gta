import {expect,test} from 'vitest';
import {CarEntry} from '../src/simulation/CarEntry';
import {streetPassengerReference} from '../src/simulation/streetPassenger';
import type {WorldCar} from '../src/simulation/WorldCar';

function crew(){
 const local={x:.45,y:.2,z:.3};
 const car={car:{body:{handle:10},nativeFramePosition:()=>local},animGroup:{},modelFlags:0,
  heading:()=>0,speed2D:()=>0,seat:()=>local,seatPose:()=>({local})} as unknown as WorldCar;
 const clips={loaded:()=>true,slot:()=>({key:'car_rollout_rhs',group:0,clip:{duration:1}})};
 const entry=new CarEntry({} as any,clips as any);
 entry.car=car;entry.phase='seated';entry.stepPassengers(0);
 const rider={modelRef:'fam1',seat:1 as const,follow:true,gang:1,keep:{health:75,hidden:true}};
 entry.passengers.push(rider,{modelRef:'fam2',seat:2,follow:true,gang:1});
 const ref=streetPassengerReference(entry,car,rider,'fam1');
 return {entry,car,rider,ref};
}

test('hiding one recruit leaves the live seat, identity and damage handling intact',()=>{
 const {entry,car,rider,ref}=crew();
 expect(entry.passengerPoses().map(p=>p.model)).toEqual(['fam2']);
 expect(entry.passengerSeatTaken(car,1)).toBe(true);
 expect(entry.passengerTargets()[0].rider).toBe(rider);
 expect(entry.ridingFollowers()).toBe(2);
 expect(entry.passengerShot(car,1,15,false)).toBe('hit');
 expect(ref.health).toBe(60);
 expect(entry.passengerPoses().map(p=>p.model)).toEqual(['fam2']);
 ref.hidden=false;
 expect(entry.passengerPoses().map(p=>p.key)).toEqual(['passenger:10:1','passenger:10:2']);
 expect(ref.streetPassenger).toBe(rider);
});

test('a passenger waiting to exit reads the live visibility flag',()=>{
 const {entry,car,rider,ref}=crew();
 expect(entry.requestPassengerExit(rider)).toBe(true);
 expect(entry.leavingPoses()).toEqual([]);
 expect(ref.populationSeat.exiting).toBe(true);
 expect(entry.passengerSeatTaken(car,1)).toBe(true);
 expect(entry.recruitedPassengers()).toContain(rider);
 ref.hidden=false;
 expect(entry.leavingPoses()).toMatchObject([{key:'passenger:10:1',model:'fam1'}]);
});

test('a hidden scripted rollout still reserves the door and can become visible mid-clip',()=>{
 const {entry,car,ref}=crew();
 const jump=entry.beginScriptJump(car,0,{model:'fam1',soundSource:ref});
 expect(jump?.running()).toBe(true);
 expect(entry.isSeatDoorInUse(car,0)).toBe(true);
 expect(entry.npcPoses()).toEqual([]);
 ref.hidden=false;
 expect(entry.npcPose()).toMatchObject({seat:1,clip:'car_rollout_rhs'});
 expect(entry.passengerPoses().map(p=>p.model)).toEqual(['fam2']);
 jump!.cancel();
 expect(entry.passengerPoses().map(p=>p.model)).toEqual(['fam1','fam2']);
});
