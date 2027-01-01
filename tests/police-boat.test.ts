import type {PathArea} from '../src/assets/pathNodes';
import {policeBoatSpawns} from '../src/simulation/boatRoutes';
import {expect,test,vi} from 'vitest';
import {WorldPolice} from '../src/simulation/WorldPolice';
import {policeBoatAssignment,policeBoatOrders,steerPoliceBoat} from '../src/simulation/nativeBoatAI';

const hull={position:{x:0,y:0,z:0},forward:{x:1,y:0},moveSpeed:{x:0,y:0}};
const target={position:{x:20,y:0,z:0},moveSpeed:{x:0,y:0}};
const pursuit=(x:number,y:number,z=0)=>steerPoliceBoat(hull,{...target,position:{x,y,z}},21,15,0);

test('a patrol circles swimmers, attacks occupied vehicles from two stars, and changes speed one task later',()=>{
 expect(policeBoatAssignment(1,true)).toBe(4);
 expect(policeBoatAssignment(1,false)).toBe(64);
 for(const [wanted,speed] of [8,10,15,20,25,30,40].entries()){
  if(wanted===0){
   expect(policeBoatOrders(21,0,true)).toBeUndefined();
   expect(policeBoatOrders(64,0,false)).toBeUndefined();
   continue;
  }
  if(wanted>=2)expect(policeBoatAssignment(wanted,true)).toBe(21);
  expect(policeBoatAssignment(wanted,false)).toBe(64);
  expect(policeBoatOrders(21,wanted,false)).toEqual({mission:64,cruiseSpeed:speed});
  expect(policeBoatOrders(64,wanted,true)).toEqual({mission:21,cruiseSpeed:10});
 }
});

test('attack leads by the 3D separation up to two seconds and retains the signed gun arc',()=>{
 const steering=(x:number,z:number)=>steerPoliceBoat(hull,{position:{x,y:0,z},moveSpeed:{x:0,y:1/6}},21,15,1);
 expect(steering(12,16).steer).toBeCloseTo(Math.atan2(10,12),5);
 expect(steering(12,80).steer).toBeCloseTo(Math.atan2(20,12),5);
 expect(pursuit(24,0,32).fire).toBe(false);
 expect(pursuit(24,0,31.99).fire).toBe(true);
 expect(pursuit(0,10).fire).toBe(false);
 expect(pursuit(0,10).steer).toBeCloseTo(Math.PI/2,5);
 expect(pursuit(0,-10)).toMatchObject({fire:true,gas:1,brake:0,handbrake:false});
 expect(pursuit(0,-10).steer).toBeCloseTo(-Math.PI/2,5);
});

test('circle offsets alternate by hull seed and reverse thrust does not reverse patrol steering',()=>{
 const circle=(seed:number,speed:number)=>steerPoliceBoat({...hull,moveSpeed:{x:speed/60,y:0}},target,64,10,seed);
 expect(circle(0,0).steer).toBeCloseTo(Math.atan2(-26,20),5);
 expect(circle(1,0).steer).toBeCloseTo(Math.atan2(12,20),5);
 expect(circle(1,15)).toMatchObject({gas:Math.fround(-.1),fire:false,steer:circle(1,0).steer});
 expect(circle(0,16)).toMatchObject({gas:Math.fround(-.2),fire:false,steer:circle(0,0).steer});
 expect(circle(0,9).gas).toBeCloseTo(.4);
});

test('offshore dispatch samples between distant nodes, stays on water and faces the suspect',()=>{
 const from={kind:'vehicle',water:true,position:[-135,22,0],baseLink:0,linkCount:1};
 const to={...from,position:[145,22,0],linkCount:0};
 const area={nodes:[from,to],links:[{area:0,node:1}]} as unknown as PathArea;
 const spawn=()=>policeBoatSpawns(new Map([[0,area]]),{x:0,y:0,z:-22},(x,y)=>x<0&&y===22?3:undefined);
 expect(spawn()).toEqual([
  {distance:75,heading:-Math.PI/2,position:{x:-75,y:4,z:-22}},
  {distance:95,heading:-Math.PI/2,position:{x:-95,y:4,z:-22}},
 ]);
 to.water=false;
 expect(spawn()).toEqual([]);
});

test('the helm absorbs armour once and a fatal hit ends the pursuit without charging a second death',()=>{
 const boat={lawEnforcer:true,occupied:false,wrecked:false,disposed:false,canStepOut:()=>true,releasePatrol:vi.fn()};
 const pilot={model:'lapd1',health:100,armour:20};
 const killed=vi.fn(),evicted=vi.fn();
 const host=Object.assign(Object.create(WorldPolice.prototype),{
  marine:new Map([[boat,pilot]]),onCrewKilled:killed,onBoatDriverOut:evicted,
 });
 expect(host.boatDriverShot(boat,30,22,false,'ped')).toBe('hit');
 expect(pilot).toMatchObject({armour:0,health:90});
 expect(host.boatDriverShot(boat,10,22,true,'ped')).toBe('killed');
 expect(host.boatDriverShot(boat,10,22,true,'ped')).toBeUndefined();
 expect(killed).toHaveBeenCalledExactlyOnceWith(boat,0,'ped');
 expect(evicted).toHaveBeenCalledExactlyOnceWith(boat,'lapd1',0);
 expect(boat.releasePatrol).toHaveBeenCalledOnce();
 expect(host.marine.size).toBe(0);
});

test('a boat keeps its mission while shore leave refreshes WAIT, then resumes after the last wait frame',()=>{
 const position={x:0,y:0,z:0},player={position:{...position,z:-22},swimming:false};
 const controls=vi.fn(),fire=vi.fn();
 const boat={lawEnforcer:true,body:{translation:()=>position,linvel:()=>position,rotation:()=>({...position,w:1})},setTrafficControls:controls};
 const pilot={mission:21,health:100,seed:1};
 const host=Object.assign(Object.create(WorldPolice.prototype),{
  sim:{player,playerVelocity:()=>position},fleet:{},law:{level:2,native:{}},marine:new Map([[boat,pilot]]),onPatrolBoatFire:fire,
 });
 function step(ms:number){
  host.gameTimeMs=ms;host.steerPatrolBoats();
  return controls.mock.calls.at(-1)!;
 }
 const held={steer:0,gas:0,brake:.2,handbrake:false};
 expect(step(10)).toEqual([64,15,held]);
 expect(step(790)).toEqual([64,10,held]);
 host.fleet.occupiedBoat={body:{translation:()=>player.position,linvel:()=>position}};
 expect(step(1011)).toEqual([21,10,held]);
 expect(step(1790)).toEqual([21,15,held]);
 expect(step(1791)).toEqual([21,15,held]);
 expect(fire).not.toHaveBeenCalled();
 expect(step(1808)).toEqual([21,15,expect.objectContaining({gas:1,fire:true})]);
 expect(fire).toHaveBeenCalledExactlyOnceWith(boat);
});

test('visible patrols resume cruising on water, follow the next link and reacquire a distant boat',()=>{
 const position={x:0,y:0,z:0},zero={...position},target={x:0,y:0,z:-100};
 const address=(node:number)=>({area:0,node});
 const nodes=[0,30,60,90].map((y,i)=>({kind:'vehicle',water:true,address:address(i),position:[0,y,0],
  baseLink:Math.max(0,i*2-1),linkCount:i===0||i===3?1:2}));
 // The road node directly below the hull must not win a coastal join.
 nodes[0].position[0]=1;
 nodes.push({...nodes[0],water:false,address:address(4),position:[0,0,0],linkCount:0});
 const navigation=[15,45,75].map((y,i)=>({position:[0,y],direction:[0,1],attachedTo:address(i+1),sameLanes:1,oppositeLanes:0,width:0}));
 const area={nodes,vehicleCount:nodes.length,navigation,lengths:Array(6).fill(30),links:[1,0,2,1,3,2].map(address),navigationLinks:[0,0,1,1,2,2].map(address)};
 const controls=vi.fn(),fire=vi.fn();
 const boat={lawEnforcer:true,body:{translation:()=>position,linvel:()=>zero,rotation:()=>({...zero,w:1})},setTrafficControls:controls};
 const pilot={mission:21,health:100,seed:1};
 const host=Object.assign(Object.create(WorldPolice.prototype),{
  sim:{player:{position:target}},fleet:{occupiedBoat:{body:{translation:()=>target,linvel:()=>zero}}},
  law:{level:0,native:{}},paths:{areas:new Map([[0,area]])},canSpawn:()=>false,random:()=>.1,
  marine:new Map([[boat,pilot]]),onPatrolBoatFire:fire,
 });
 function step(){
  host.steerPatrolBoats();
  return controls.mock.calls.at(-1)!;
 }
 expect(step()).toEqual([1,8,expect.objectContaining({gas:1,handbrake:false})]);
 expect(pilot).toMatchObject({cruise:{link:{from:nodes[0],to:nodes[1]}}});
 position.z=-14;
 step();
 expect(pilot).toMatchObject({cruise:{link:{from:nodes[1],to:nodes[2]}}});
 host.law.level=2;host.law.native.backOff=true;
 expect(step().slice(0,2)).toEqual([1,8]);
 host.noPoliceZone=()=>true;
 expect(step()[0]).toBe(0);
 host.noPoliceZone=()=>false;host.law.native.backOff=false;
 expect(fire).not.toHaveBeenCalled();
 expect(step().slice(0,2)).toEqual([21,34]);
 expect(step().slice(0,2)).toEqual([21,15]);
 expect(pilot).toHaveProperty('cruise',undefined);
 // A one-star reacquisition starts a block, never a gun attack.
 host.law.level=0;
 expect(step()[0]).toBe(1);
 host.law.level=1;
 expect(step().slice(0,2)).toEqual([4,25]);
 expect(pilot).toMatchObject({block:{next:{to:nodes[3]}}});
 position.z=-82;
 expect(step()[0]).toBe(5);
 position.z=-96;
 step();
 expect(step()).toEqual([6,15,{gas:0,steer:0,brake:1,handbrake:true}]);
 expect(fire).not.toHaveBeenCalled();
});

test('reacquiring inside the ten-unit box orders a living driver out once the hull settles',()=>{
 const zero={x:0,y:0,z:0},leave=vi.fn();
 let settled=false;
 const boat={lawEnforcer:true,body:{translation:()=>zero,linvel:()=>zero,rotation:()=>({...zero,w:1})},
  setTrafficControls:vi.fn(),releasePatrol:vi.fn(),canStepOut:()=>settled};
 const pilot={mission:64,health:80,armour:7,model:'lapd1',cruise:{speed:10}};
 const host=Object.assign(Object.create(WorldPolice.prototype),{
  sim:{player:{position:{x:10,y:0,z:-10},swimming:true},playerVelocity:()=>zero},fleet:{},law:{level:2,native:{}},
  marine:new Map([[boat,pilot]]),onBoatDriverLeave:leave,
 });
 host.steerPatrolBoats();
 expect(leave).not.toHaveBeenCalled();
 expect(boat.setTrafficControls).toHaveBeenCalledWith(0,0,expect.objectContaining({handbrake:true}));
 settled=true;
 host.steerPatrolBoats();host.steerPatrolBoats();
 expect(leave).toHaveBeenCalledExactlyOnceWith(boat,'lapd1',{health:80,armour:7});
 expect(boat.releasePatrol).toHaveBeenCalledOnce();
 expect(host.marine.size).toBe(0);
});
