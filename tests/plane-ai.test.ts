import {expect,test} from 'vitest';
import {MISSION_PLANE_CRASH_AND_BURN,MISSION_PLANE_DOG_FIGHT_PLAYER,MISSION_PLANE_FOLLOW_ENTITY,MISSION_PLANE_FLYINDIRECTION,MISSION_PLANE_FLYTOCOORS,newPlaneAI,planeGroundAhead,planeSearchDue,steerAIPlane,type PlaneAIBody,type PlanePilot} from '../src/simulation/nativePlaneAI';

/** A plane flying north at 0.8 a step, level, over open sea. */
const body=(o:Partial<PlaneAIBody>={}):PlaneAIBody=>({position:[0,0,100],moveSpeed:[0,.8,0],right:[1,0,0],forward:[0,1,0],up:[0,0,1],onGround:false,...o});
const pilot=(o:Partial<PlanePilot>={}):PlanePilot=>({mission:MISSION_PLANE_FLYTOCOORS,destination:[-500,0,100],tempAction:0,rc:false,...o});
const open={lineOfSight:()=>undefined};

test.each([[2,-1],[3,1]])('mission 57 fixes rudder and bank by seed %i without a heading or gear search',(seed,sign)=>{
 const ai=newPlaneAI(.75);
 Object.assign(ai,{accelPrev:.8,accel:.8,altitude:118,heading:1.1,retractGear:true,steeringFactor:.5});
 const previous={...ai};
 const crash=pilot({mission:MISSION_PLANE_CRASH_AND_BURN,tempAction:15,tempActionFinish:50});
 const world={lineOfSight:()=>{throw new Error('unexpected crash terrain search');}};
 expect(crash.mission).toBe(57);
 expect(steerAIPlane(ai,body(),crash,world,50,true,1,undefined,seed)).toBe(true);
 expect(ai).toEqual({...previous,pitch:-.3,accel:-0,roll:sign,rudder:sign,retractGear:false});
 expect(crash.tempAction).toBe(15);
 // Expiring an old dogfight maneuver still dispatches the crash, even on wheels.
 ai.roll=0;ai.rudder=0;ai.accel=1;
 expect(steerAIPlane(ai,body({onGround:true}),crash,world,51,true,1,[50,100,200],seed)).toBe(true);
 expect(ai).toEqual({...previous,pitch:-.3,accel:-0,roll:sign,rudder:sign,retractGear:false});
 expect(crash.tempAction).toBe(0);
});

test('the search runs once a second, staggered by the seed',()=>{
 expect(planeSearchDue(2010,1990,0)).toBe(true);
 expect(planeSearchDue(2010,1995,500)).toBe(false);
 expect(planeSearchDue(2510,2495,500)).toBe(true);
});

test('with the way clear it takes the heading to its point and the higher of its altitudes; banks into the turn',()=>{
 const ai=newPlaneAI(Math.PI/2);ai.minAltitude=20;ai.maxAltitude=80;
 // Flying long since off the ground, the point due west (to its left).
 steerAIPlane(ai,body(),pilot(),open,100000,true,1);
 // The second pass replaces the 15 degree fallback with the direct route.
 expect(ai.heading).toBeCloseTo(Math.PI,5);expect(ai.headingPrev).toBeCloseTo(Math.PI,5);
 expect(ai.altitude).toBe(80);
 expect(ai.retractGear).toBe(true);
 // The rudder left, the roll toward the left (FlyingControl's roll negative), the throttle the constructor's full.
 expect(ai.rudder).toBeLessThan(0);expect(ai.roll).toBeLessThan(0);expect(ai.accel).toBe(1);
});

test('with every way ahead blocked it turns back and climbs to 500',()=>{
 const ai=newPlaneAI(0);
 steerAIPlane(ai,body(),pilot(),{lineOfSight:(_from,to)=>to},100000,true,1);
 expect(ai.headingPrev).toBeCloseTo(Math.PI*2,5);expect(ai.altitude).toBe(500);
 expect(planeGroundAhead(body(),{lineOfSight:()=>[0,0,70]},0)).toBe(100000);
});

test('on its wheels it holds the heading it was made with by the rudder and lifts the nose above lift-off speed',()=>{
 const ai=newPlaneAI(Math.PI/2+.05);
 steerAIPlane(ai,body({onGround:true,moveSpeed:[0,.3,0]}),pilot({mission:MISSION_PLANE_FLYINDIRECTION}),open,100000,false,1);
 expect(ai.pitch).toBe(0);expect(ai.roll).toBe(0);expect(ai.rudder).toBeCloseTo(-.5,5);
 steerAIPlane(ai,body({onGround:true,moveSpeed:[0,.6,0]}),pilot({mission:MISSION_PLANE_FLYINDIRECTION}),open,100100,false,1);
 expect(ai.pitch).toBeCloseTo(.4,5);
 // It steers for takeoff for 4 seconds after the wheels lift.
 const takeoff=body({moveSpeed:[0,.6,0]}),departure=pilot({mission:MISSION_PLANE_FLYINDIRECTION});
 steerAIPlane(ai,takeoff,departure,open,104100,false,1);
 expect(ai.retractGear).toBe(false);
 steerAIPlane(ai,takeoff,departure,open,104101,false,1);
 expect(ai.retractGear).toBe(true);
 steerAIPlane(ai,body({onGround:true}),departure,open,104200,false,1);
 expect(ai.retractGear).toBe(false);
 expect(steerAIPlane(ai,body(),pilot({mission:0}),open,103000,false,1)).toBe(false);
});

test('following an entity it heads for it at the entity\'s height, and does nothing once the entity has gone',()=>{
 const ai=newPlaneAI(0);
 expect(steerAIPlane(ai,body(),pilot({mission:37}),open,100000,true,1,[0,500,240])).toBe(true);
 expect(ai.heading).toBeCloseTo(Math.PI/2,5);expect(ai.maxAltitude).toBe(240);expect(ai.altitude).toBe(240);
 expect(steerAIPlane(ai,body(),pilot({mission:37}),open,100000,true,1,undefined)).toBe(false);
});

test('attacking the player it heads for where he will be, at his height',()=>{
 const ai=newPlaneAI(0);
 expect(steerAIPlane(ai,body(),pilot({mission:35}),open,100000,true,1,[-300,300,15])).toBe(true);
 expect(ai.heading).toBeCloseTo(Math.PI*3/4,5);expect(ai.maxAltitude).toBe(15);
 expect(steerAIPlane(ai,body(),pilot({mission:59}),open,100000,true,1,[0,300,15])).toBe(true);
 expect(ai.heading).toBeCloseTo(Math.PI/2,5);
});

test('a dogfight chases the predicted target, breaks away, and resumes chasing only after reaching its point',()=>{
 const ai=newPlaneAI(0),p=pilot({mission:MISSION_PLANE_DOG_FIGHT_PLAYER});
 const rolls=[500,0,0x7fffffff],world={...open,rand:()=>rolls.shift()??0};
 const target:[number,number,number]=[400,500,140];
 expect(steerAIPlane(ai,body(),p,world,100000,true,1,target)).toBe(true);
 // The frame choosing the breakaway still chases the target.
 expect(ai.heading).toBeCloseTo(Math.atan2(500,400));expect(ai.maxAltitude).toBe(140);
 expect(p.dogfightBreakaway).toBe(true);
 expect(p.destination[0]).toBe(100);expect(p.destination[1]).toBeCloseTo(800);expect(p.destination[2]).toBe(190);
 steerAIPlane(ai,body(),p,world,100020,false,1,[-900,-900,20]);
 expect(ai.heading).toBeCloseTo(Math.atan2(800,100));expect(ai.maxAltitude).toBe(190);
 // Within 50 across, regardless of altitude: keep this step's heading, switch on the following step.
 steerAIPlane(ai,body({position:[100,775,10]}),p,world,100040,false,1,target);
 expect(p.dogfightBreakaway).toBe(false);expect(ai.heading).toBeCloseTo(Math.PI/2);expect(ai.maxAltitude).toBe(190);
 steerAIPlane(ai,body(),p,world,100060,false,1,[-900,0,20]);
 expect(ai.heading).toBeCloseTo(Math.PI);expect(ai.maxAltitude).toBe(20);
});

test('a dogfight does not invent a target, and only the native random mark starts a breakaway',()=>{
 const ai=newPlaneAI(0),p=pilot({mission:MISSION_PLANE_DOG_FIGHT_PLAYER}),world={...open,rand:()=>499};
 expect(steerAIPlane(ai,body(),p,world,100000,true,1)).toBe(false);
 steerAIPlane(ai,body(),p,world,100000,true,1,[0,500,240]);
 expect(p.dogfightBreakaway).not.toBe(true);expect(ai.heading).toBeCloseTo(Math.PI/2);
 expect(ai.maxAltitude).toBe(240);expect(ai.accel).toBe(1);expect(ai.retractGear).toBe(true);
});

test('the first pass keeps a usable fallback if the direct and outer headings are blocked',()=>{
 const ai=newPlaneAI(Math.PI/2);
 // Looking west from north, only the ray 15 degrees north of west is clear.
 steerAIPlane(ai,body(),pilot(),{lineOfSight:(from,to)=>{
  const angle=Math.atan2(to[1]-from[1],to[0]-from[0]);
  return Math.abs(angle-11*Math.PI/12)<.001?undefined:to;
 }},100000,true,1);
 expect(ai.headingPrev).toBeCloseTo(Math.PI-.2617994*1.1,5);
 expect(ai.altitude).toBe(20);
});

test('a turn under 30 degrees starts the search on the requested course',()=>{
 const ai=newPlaneAI(0),directions:number[]=[];
 const facing=-Math.PI/8;
 steerAIPlane(ai,body({forward:[Math.cos(facing),Math.sin(facing),0]}),pilot({destination:[500,0,100]}),{
  lineOfSight:(from,to)=>{directions.push(Math.atan2(to[1]-from[1],to[0]-from[0]));return undefined;},
 },100000,true,1);
 expect(directions).toHaveLength(6);
 expect(directions[0]).toBeCloseTo(0,6);
});

const closePlane={position:[0,-40,100],forward:[0,1,0]} as const;
test('an attacking plane can fly straight, break either way or pull up after steering',()=>{
 for(const [roll,action,delay,mask] of [[12,16,1500,1023],[13,17,700,511],[14,18,700,511],[15,15,3000,2047]]){
  const ai=newPlaneAI(0),p=pilot({mission:35}),draws=[roll+256,4095];
  const world={...open,playerPlane:closePlane,rand:()=>draws.shift()!};
  // The other aircraft is behind us, flying in the same direction. Its predicted point is ahead.
  steerAIPlane(ai,body(),p,world,100000,true,1,[0,120,100]);
  expect(p.tempAction).toBe(action);
  expect(draws).toHaveLength(0);
  expect(ai.pitch).toBe(0);
  steerAIPlane(ai,body(),p,world,100000+delay+mask,false,1,[0,120,100]);
  expect(ai.pitch).toBe(action===15?1:0);
  expect(draws).toHaveLength(0);
  expect(p.tempAction).toBe(action);
  steerAIPlane(ai,body(),p,open,100001+delay+mask,false,1,[0,120,100]);
  expect(p.tempAction).toBe(0);
  expect(ai.pitch).toBe(0);
 }
});

test('close passes check current 3D separation, relative height and the target aircraft nose',()=>{
 const check=(x:number,y:number,z:number,roll:number,mission=59)=>{
  const p=pilot({mission}),draws=[roll,0];
  const world={...open,rand:()=>draws.shift()!,playerPlane:{...closePlane,position:[x,y,z] as const}};
  steerAIPlane(newPlaneAI(0),body(),p,world,100000,true,1,[0,0,100]);
  return [p.tempAction,draws.length];
 };
 expect(check(0,-70,100,12)).toEqual([0,2]);
 expect(check(0,-69,86,12)).toEqual([0,2]);
 expect(check(0,-40,85,12)).toEqual([0,2]);
 expect(check(0,-40,86,12)).toEqual([16,0]);
 expect(check(0,40,100,13)).toEqual([0,1]);
 expect(check(40,-10,100,15)).toEqual([0,1]);
 expect(check(40,-10,100,14)).toEqual([18,0]);
 expect(check(0,-40,100,11)).toEqual([0,1]);
 expect(check(0,-40,100,15,MISSION_PLANE_DOG_FIGHT_PLAYER)).toEqual([0,1]);
 expect(check(0,-40,100,15,MISSION_PLANE_FOLLOW_ENTITY)).toEqual([0,2]);
});

test('a temporary pass changes the terrain scan while preserving the predicted target course',()=>{
 for(const [move,offset] of [[12,0],[13,-2],[14,2]]){
  const p=pilot({mission:35}),ai=newPlaneAI(0),angles:number[]=[];
  const draws=[move,511];
  steerAIPlane(ai,body(),p,{...open,playerPlane:closePlane,rand:()=>draws.shift()!},100000,false,1,[200,0,100]);
  steerAIPlane(ai,body(),p,{lineOfSight:(from,to)=>{
   angles.push(Math.atan2(to[1]-from[1],to[0]-from[0]));return undefined;
  }},101000,true,1,[200,0,100]);
  // The second scan starts on the temporary course, then stores the
  // target heading plus any offset needed to avoid a terrain hit.
  const base=Math.PI/2+offset;
  expect(angles.at(-1)).toBeCloseTo(Math.atan2(Math.sin(base),Math.cos(base)));
  expect(ai.headingPrev).toBeCloseTo(0);
 }
});

test('a slow plane releases its pull-up early after applying this frame of pitch',()=>{
 const p=pilot({mission:35}),ai=newPlaneAI(0),target:[number,number,number]=[0,100,100];
 steerAIPlane(ai,body(),p,{...open,playerPlane:closePlane,rand:()=>15},100000,true,1,target);
 expect(p.tempAction).toBe(15);
 steerAIPlane(ai,body({moveSpeed:[0,.3,0]}),p,open,100020,false,1,target);
 expect(ai.pitch).toBe(1);
 expect(p.tempAction).toBe(0);
 expect(p.tempActionFinish).toBeUndefined();
 steerAIPlane(ai,body(),p,open,100040,false,1,target);
 expect(ai.pitch).toBe(0);
});
