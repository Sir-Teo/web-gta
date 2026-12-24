import {expect,test,vi} from 'vitest';
import {WorldCar} from '../src/simulation/WorldCar';
import {stepOverturn,crawlOutSide,type OverturnState} from '../src/vehicle/nativeCarUpsideDown';
import {EVENT,EVENT_PRIORITY} from '../src/ped/nativeDecisionMaker';

test('the car check needs a stable body and distinguishes a side from an inverted roof',()=>{
 const check=(up:number,contacts:number,speed=0)=>{
  const body={rotation:()=>({x:Math.sqrt((1-up)/2),z:0}),linvel:()=>({x:speed,y:0,z:0}),angvel:()=>({x:0,y:0,z:0})};
  const car=Object.assign(Object.create(WorldCar.prototype),{car:{body},wheelGround:Array(contacts).fill(true)});
  return car.upsideDownForCheck();
 };
 expect(check(-1,4,.51)).toBe(false);
 expect(check(-1,4,.5)).toBe(true);
 expect(check(.29,4)).toBe(false);
 expect(check(.29,3)).toBe(true);
 expect(check(.31,0)).toBe(false);
});
test('event 45 needs more than 2000 whole milliseconds and then delays the exit once',()=>{
 const random=vi.fn(()=>.99999),state:OverturnState={};
 const step=(ms:number,overturned=true,follower=false,enabled=true)=>stepOverturn(state,ms,overturned,follower,enabled,random);
 step(1900);step(500,false);step(2400,true,true);
 for(let i=0;i<100;i++)expect(step(20.9)).toBeUndefined();
 expect(state.overturnedMs).toBe(2000);
 expect(step(10,true,false,false)).toBeUndefined();
 expect(random).not.toHaveBeenCalled();
 expect(step(1)).toBe('event');
 expect(EVENT.carUpsideDown).toBe(45);expect(EVENT_PRIORITY[45]).toBe(18);
 expect(step(398)).toBeUndefined();
 expect(step(1)).toBe('leave');
 expect(random).toHaveBeenCalledTimes(1);
});
test('an upside-down exit uses the crawl on the accessible side',()=>{
 expect(crawlOutSide(-.5,true)).toBe(true);
 expect(crawlOutSide(-.51,true)).toBe(false);
 expect(crawlOutSide(.5,false)).toBe(true);
 expect(crawlOutSide(.51,false)).toBe(false);
});
