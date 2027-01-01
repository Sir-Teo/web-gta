import {describe,expect,test} from 'vitest';
import {WALK_ROUND_PAD,crossesObject,routePastCoveredPoint,routeRoundObject,stepCarDoorRoute,walkRoundCar,type CarFootprint} from '../src/ped/nativeWalkRoundCar';

/** A car at the origin facing +x: 2.5 half length, 1 half width. */
const car:CarFootprint={center:{x:0,z:0},forward:{x:1,z:0},halfLength:2.5,halfWidth:1};
const L=2.5+WALK_ROUND_PAD,W=1+WALK_ROUND_PAD;

describe('CTaskComplexWalkRoundCar’s way round',()=>{
 test('a point under the bonnet sends a pedestrian past the nose without changing the target',()=>{
  const point={x:1.8,z:0},route=routePastCoveredPoint({x:0,z:-2},point,car)!;
  expect(route[0]).toEqual({x:L,z:-W});
  expect(route.at(-1)!.x).toBeCloseTo(L);
  expect(route.at(-1)!.z).toBeGreaterThan(0);
  expect(point).toEqual({x:1.8,z:0});
 });
 test('a covered point across a rotated car can be reached around its unblocked end',()=>{
  const box={...car,forward:{x:0,z:1}};
  const route=routePastCoveredPoint({x:-3,z:0},{x:0,z:0},box,(_,b)=>b.z>0)!;
  expect(route[0]).toEqual({x:-W,z:-L});
  expect(route.at(-1)).toEqual({x:W,z:0});
 });
 test('a door in the padding and a coincident point need no extended route',()=>{
  expect(routePastCoveredPoint({x:0,z:-4},{x:0,z:-1.2},car)).toBeUndefined();
  expect(routePastCoveredPoint(car.center,car.center,car)).toBeUndefined();
 });
 test('a clear way is walked straight',()=>{
  expect(walkRoundCar({x:-6,z:4},{x:6,z:4},car)).toBeUndefined();
 });
 test('across the car, the ped heads for the nearer corner on the shorter side',()=>{
  // From below the car to above it, a little right of centre: the right-hand corners are the shorter way.
  const via=walkRoundCar({x:1,z:-5},{x:1,z:5},car)!;
  expect(via.x).toBeCloseTo(L,6);expect(via.z).toBeCloseTo(-W,6);
  // At that corner the next is along the end, and from there the way is clear.
  const next=walkRoundCar(via,{x:1,z:5},car)!;
  expect(next.x).toBeCloseTo(L,6);expect(next.z).toBeCloseTo(W,6);
  expect(walkRoundCar(next,{x:1,z:5},car)).toBeUndefined();
 });
 test('the box turns with the car',()=>{
  const turned:CarFootprint={...car,forward:{x:0,z:1}};
  const via=walkRoundCar({x:-5,z:1},{x:5,z:1},turned)!;
  // Facing +z the car is long along z; round its +z end.
  expect(via.z).toBeCloseTo(L,6);expect(Math.abs(via.x)).toBeCloseTo(W,6);
 });
 test('a ped set down inside the padding steps out across the nearer side first',()=>{
  const out=walkRoundCar({x:.5,z:-1.2},{x:.5,z:6},car)!;
  expect(out.x).toBeCloseTo(.5,6);expect(out.z).toBeLessThan(-W);
  // Even along the car: walking on beside the body snags on it.
  const along=walkRoundCar({x:.5,z:-1.2},{x:8,z:-2},car)!;
  expect(along.z).toBeLessThan(-W);
 });
 test('a goal at the door, inside the padding, is walked at once the car itself is not in the way',()=>{
  expect(walkRoundCar({x:.5,z:-4},{x:.5,z:-1.3},car)).toBeUndefined();
  // From the far side the car is still gone round.
  expect(walkRoundCar({x:.5,z:4},{x:.5,z:-1.3},car)).toBeDefined();
 });
 test('a ped that has strayed inside the padding at the car’s end still goes round to a door on the far side',()=>{
  // Just off the front bumper, on the +z side, for the door on the -z side: straight on is through the body.
  const via=walkRoundCar({x:2.7,z:.4},{x:.5,z:-1.3},car)!;
  expect(via).toBeDefined();
  expect(via.x).toBeCloseTo(L,6);expect(via.z).toBeCloseTo(-W,6);
  // Inside the padding with the body not in the way, the door is walked at once.
  expect(walkRoundCar({x:.5,z:-1.6},{x:.5,z:-1.3},car)).toBeUndefined();
 });
});

test('the object route chooses the opposite side if a wall blocks a later leg',()=>{
 const from={x:-5,z:.5},target={x:5,z:.5};
 const route=routeRoundObject(from,target,car,.35,(a,b)=>a.z>1&&b.z>1);
 expect(route).toEqual([{x:-2.85,z:-1.35},{x:2.85,z:-1.35}]);
});

test('an escape from the object padding must lead back to the original target',()=>{
 const from={x:2.5,z:1.2},target={x:5,z:0},pad=.35;
 const wall=(a:{x:number;z:number},b:{x:number;z:number})=>a.z>=1.35&&b.z<1.35;
 expect(routeRoundObject(from,target,car,pad,wall)?.[0]).toEqual({x:2.9,z:1.2});
 expect(routeRoundObject(from,target,car,pad,(a,b)=>wall(a,b)||a===from&&b.x>a.x)).toBeUndefined();
});

test('the door route advances past the corner, survives the turn, and ends once the door is clear',()=>{
 const door={x:.5,z:1.4};
 const route=stepCarDoorRoute({x:1,z:-4},door,car)!;
 expect(route.points).toEqual([{x:L,z:-W},{x:L,z:W}]);
 expect(stepCarDoorRoute({x:L-.25,z:-W},door,car,route)).toBe(route);
 expect(route.at).toBe(1);
 expect(stepCarDoorRoute({x:L-.6,z:-W},door,car,route)).toBe(route);
 expect(route.at).toBe(1);
 expect(stepCarDoorRoute({x:L,z:W},door,car,route)).toBeUndefined();
});

test('a car moving the door far enough replaces the route during approach',()=>{
 const from={x:1,z:-4},door={x:.5,z:1.4};
 const route=stepCarDoorRoute(from,door,car)!;
 expect(stepCarDoorRoute(from,{...door,x:door.x+.05},car,route)).toBe(route);
 const moved={...car,center:{x:.2,z:0}};
 expect(stepCarDoorRoute(from,{...door,x:door.x+.2},moved,route)?.points[0]).toEqual({x:L+.2,z:-W});
});

test('the door route takes the first test that leaves a way round, and goes round the car even when none does',()=>{
 const from={x:1,z:-4},door={x:.5,z:1.4};
 const right=stepCarDoorRoute(from,door,car)!.points;
 expect(right.every(p=>p.x>0)).toBe(true);
 const noRight=(_:{x:number},b:{x:number})=>b.x>2,all=()=>true;
 const left=stepCarDoorRoute(from,door,car,undefined,[noRight])!.points;
 expect(left.every(p=>p.x<0)).toBe(true);
 expect(stepCarDoorRoute(from,door,car,undefined,[all,noRight])!.points).toEqual(left);
 expect(stepCarDoorRoute(from,door,car,undefined,[all,all])!.points).toEqual(right);
});

test('object anticipation clips the intended leg against the rotated, padded box',()=>{
 const box={center:{x:0,z:0},forward:{x:0,z:1},halfLength:2,halfWidth:.65};
 const from={x:-4,z:2.3};
 expect(crossesObject(from,{x:-.5,z:2.3},box)).toBe(false);
 expect(crossesObject(from,{x:-.49,z:2.3},box)).toBe(true);
 expect(crossesObject({x:-4,z:2.36},{x:4,z:2.36},box)).toBe(false);
});

test('an ambulance passenger clears the rear corner before turning to either back door',()=>{
 const van={center:{x:-.006,z:.362},forward:{x:0,z:-1},halfLength:3.642,halfWidth:1.357};
 for(const side of [-1,1]){
  const door={x:side*.445,z:4.371};
  const route=stepCarDoorRoute({x:5.4,z:0},door,van)!;
  expect(route.points).toHaveLength(1);
  // The centre line now clears the bumper but a capsule would clip its edge.
  expect(stepCarDoorRoute({x:2.487,z:3.841},door,van,route)).toBe(route);
  // A clear line for the whole body permits a shortcut before the waypoint.
  expect(stepCarDoorRoute({x:2.9,z:4.5},door,van,route)).toBeUndefined();
 }
});

test('a front passenger keeps the corner until clear and drops it if the vehicle moves away',()=>{
 const van={center:{x:-.006,z:.362},forward:{x:0,z:-1},halfLength:3.642,halfWidth:1.357};
 const door={x:1.95,z:-.466},from={x:1.45,z:4.1};
 const route=stepCarDoorRoute({x:-3.18,z:7.67},door,van)!;
 expect(stepCarDoorRoute(from,door,van,route)).toBe(route);
 expect(stepCarDoorRoute({x:2,z:3.8},door,van,route)).toBeUndefined();
 expect(stepCarDoorRoute(from,{...door,x:.95},{...van,center:{...van.center,x:-1.006}},route)).toBeUndefined();
});

test('a Ranger passenger approaching along the body stays outside the capsule margin',()=>{
 const ranger={center:{x:0,z:-.128},forward:{x:0,z:-1},halfLength:2.954,halfWidth:1.461};
 const door={x:1.72,z:.574};
 const route=stepCarDoorRoute({x:1.9,z:2.2},door,ranger)!;
 expect(route.points[route.at].x).toBeCloseTo(1.786);
 expect(route.points[route.at].z).toBeCloseTo(door.z);
 expect(route.door).toEqual(door);
 expect(stepCarDoorRoute({x:3,z:door.z},door,ranger)).toBeUndefined();
 expect(stepCarDoorRoute({x:1.786,z:1},door,ranger,route)).toBeUndefined();
});

test('an Enforcer back door inside the capsule margin still routes past the bumper',()=>{
 const enforcer={center:{x:.006,z:.275},forward:{x:0,z:-1},halfLength:3.822,halfWidth:1.314};
 const door={x:-.307,z:4.41};
 const route=stepCarDoorRoute({x:3.818,z:3.818},door,enforcer)!;
 expect(route.points[route.at].x).toBeCloseTo(2.07);
 expect(route.points[route.at].z).toBeCloseTo(4.847);
 expect(stepCarDoorRoute({x:door.x,z:5.9},door,enforcer)).toBeUndefined();
});

test('a recessed cab door is reached via the outside of the header, then the original door',()=>{
 // Model 532. The header overhangs the cab by nearly a metre on the left.
 const box={center:{x:-.052,z:-1.624},forward:{x:0,z:-1},halfLength:4.069,halfWidth:4.26};
 const door={x:-3.455,z:-3.162},from={x:5,z:0};
 const route=stepCarDoorRoute(from,door,box)!;
 expect(route.door).toEqual(door);
 expect(route.points[0].x).toBeGreaterThan(4.2);
 expect(route.points[0].z).toBeGreaterThan(2.44);
 expect(route.points[1].x).toBeLessThan(-4.31);
 expect(stepCarDoorRoute(route.points[0],door,box,route)?.at).toBe(1);
 expect(stepCarDoorRoute({x:-4.5,z:-3.2},door,box,route)).toBeUndefined();
 expect(stepCarDoorRoute({x:-3.8,z:-3},door,box)).toBeUndefined();
});
