import {expect,test,vi} from 'vitest';
import {BoatRoster,boatCruiseLimit,boatTrafficSpeed} from '../src/simulation/boatRoutes';
import {RoadTrafficStandoff} from '../src/vehicle/nativeCarCtrl';
import type {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldTraffic} from '../src/simulation/WorldTraffic';

test('only Squalo, Speeder and Jetmax use the faster civilian range',()=>{
 for(const id of [446,452,493])expect([0,.5,.999].map(draw=>boatTrafficSpeed(id,draw))).toEqual([25,30,34]);
 for(const id of [453,454,472,473,484])expect([0,.5,.999].map(draw=>boatTrafficSpeed(id,draw))).toEqual([15,19,23]);
});

test('choose by live references, then uses, keeping group order and rejecting a winner used twice',()=>{
 const models=[454,452,453],refs=new Map<number,number>(),pool=new BoatRoster();
 const pick=()=>pool.pick(models,refs,()=>0);
 expect(pick()).toBe(454);
 pool.used(454);
 expect(pick()).toBe(452);
 refs.set(452,1);
 expect(pick()).toBe(454);
 pool.used(454);
 expect(pick()).toBeUndefined();
 refs.clear();
 expect(pick()).toBe(452);
 expect(pool.pick([],refs,()=>0)).toBeUndefined();
});

test('a civilian helm takes damage once and releases its hull on death',()=>{
 const hull={releaseTraffic:vi.fn(),canStepOut:()=>true};
 const onBoatDriverKilled=vi.fn(),driver={health:100,speed:25};
 const traffic=Object.assign(Object.create(WorldTraffic.prototype),{boats:new Map([[hull,driver]]),onBoatDriverKilled});
 expect(traffic.boatDriverShot(hull,22,false,'ped')).toBe('hit');
 expect(driver.health).toBe(78);
 expect(traffic.boatDriverShot(hull,22,true,'remote')).toBe('killed');
 expect(traffic.boatDriverShot(hull,22,true,'remote')).toBeUndefined();
 expect(traffic.boats.size).toBe(0);
 expect(hull.releaseTraffic).toHaveBeenCalledOnce();
 expect(onBoatDriverKilled).toHaveBeenCalledExactlyOnceWith(hull,'remote',true);
});

test('a water draw respects clearance and rechecks the budget after loading before charging model use',async()=>{
 const from={kind:'vehicle',water:true,address:{area:0,node:0},baseLink:0,linkCount:1,position:[-90,0,0]};
 const to={...from,address:{area:0,node:1},position:[-40,0,0]};
 const navigation={attachedTo:from.address,direction:[-1,0],position:[-65,0],oppositeLanes:1,sameLanes:0};
 const areas=new Map([[0,{nodes:[from,to],links:[to.address],navigationLinks:[from.address],navigation:[navigation]}]]);
 const body={setLinvel:vi.fn()},hull={body,modelId:452,occupied:false,releaseTraffic:vi.fn()};
 let room=true,fill=true;
 const spawnTrafficBoat=vi.fn(async(_model,_position,_heading,valid)=>{
  if(fill)room=false;
  return valid()?hull:undefined;
 });
 const fleet={boats:new Set(),bikes:new Set(),cars:new Set(),waterLevel:()=>3,canChangePopulation:()=>true,
  trafficBoatModels:()=>[452],trafficCarBounds:async()=>({min:[-1,-4,0],max:[1,4,1]}),spawnTrafficBoat};
 const point={x:0,y:3,z:0},roster=new BoatRoster(),used=vi.spyOn(roster,'used'),onBoatDriverLeave=vi.fn();
 const traffic=Object.assign(Object.create(WorldTraffic.prototype),{fleet,sim:{worldFocus:point,player:{position:point}},paths:{areas},
  boats:new Map(),boatRoster:roster,hasTrafficRoom:()=>room,playerVelocity:()=>({x:0,y:0}),onBoatDriverLeave});
 const draw=(x=-65)=>traffic.tryBoat({node1:from,node2:to,position:{x,y:0,z:0},t:(x+90)/50});
 expect(await draw(-40)).toBe(false);
 expect(spawnTrafficBoat).not.toHaveBeenCalled();
 expect(await draw()).toBe(false);
 expect(used).not.toHaveBeenCalled();
 room=true;fill=false;
 expect(await draw()).toBe(true);
 expect(used).toHaveBeenCalledExactlyOnceWith(452);
 expect(spawnTrafficBoat.mock.calls.at(-1)?.[1]).toMatchObject({x:-65,y:3});
 expect(body.setLinvel.mock.calls[0][0].x).toBeGreaterThan(0);
 expect(traffic.boats.get(hull)).toMatchObject({health:100,link:{from,to}});
 hull.occupied=true;
 traffic.steerBoats();traffic.steerBoats();
 expect(hull.releaseTraffic).toHaveBeenCalledOnce();
 expect(onBoatDriverLeave).toHaveBeenCalledExactlyOnceWith(hull,100);
});

test('a cruising hull brakes for a stationary boat ahead, ignoring itself, hazards astern and overhead',()=>{
 const hull=(ahead:number,up=0)=>({car:{body:{
  translation:()=>({x:0,y:up,z:-ahead}),rotation:()=>({x:0,y:0,z:0,w:1}),linvel:()=>({x:0,y:0,z:0})}},
  assets:{collision:{bounds:{center:[0,0,0]}}},nativeBody:{boundsMin:{x:-1,y:-3,z:-1},boundsMax:{x:1,y:3,z:1}},
 } as unknown as import('../src/simulation/WorldBoat').WorldBoat);
 const own=hull(0),other=hull(6.5);
 const speed=()=>boatCruiseLimit(own,boats,20);
 const boats=new Set([own,hull(-6.5),hull(6.5,4),hull(14)]);
 expect(speed()).toBe(20);
 boats.add(other);
 expect(speed()).toBe(0);
 other.disposed=true;
 expect(speed()).toBe(20);
});

test('only the first still boat breaks a head-on jam after 15 seconds, never against CJ',()=>{
 const hull=(z:number,back:boolean)=>({car:{body:{
  translation:()=>({x:0,y:0,z}),rotation:()=>({x:0,y:back?1:0,z:0,w:back?0:1}),linvel:()=>({x:0,y:0,z:0})}},
  assets:{collision:{bounds:{center:[0,0,0]}}},nativeBody:{boundsMin:{x:-1,y:-3,z:-1},boundsMax:{x:1,y:3,z:1}},
 } as unknown as WorldBoat);
 const a=hull(0,false),b=hull(-6.5,true),boats=new Set([a,b]);
 const clock=new RoadTrafficStandoff(),route={speed:20,avoidCars:false};
 const speed=(boat:WorldBoat,now:number)=>boatCruiseLimit(boat,boats,route.speed,{route,clock,now});
 expect(speed(b,100)).toBe(0);
 expect(speed(a,15100)).toBe(0);
 expect(speed(b,15101)).toBe(0);
 b.occupied=true;
 expect(speed(a,15101)).toBe(0);
 expect(route.avoidCars).toBe(false);
 b.occupied=false;
 expect(speed(a,15101)).toBe(12);
 expect(route.avoidCars).toBe(true);
});
