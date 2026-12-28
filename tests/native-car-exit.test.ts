import {afterEach,beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {CarExitSpace,oppositeExitDoor,selectExitDoor,type ExitDoor,type ExitSurface} from '../src/simulation/nativeCarExit';
import {CAR_SOLVER_GROUPS,PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';
import type {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});
const worlds:RAPIER.World[]=[];
afterEach(()=>{for(const world of worlds.splice(0))world.free();});

test.each([0,1,2,3] as const)('only an available opposite door replaces blocked door %i',door=>{
 const other=oppositeExitDoor(door);
 expect(other).toBe(door^1);
 const canUse=(d:ExitDoor)=>d===other,no=()=>false,yes=()=>true;
 expect(selectExitDoor(door,yes,yes,yes,false,no)).toBe(door);
 expect(selectExitDoor(door,canUse,no,no,false,yes)).toBe(other);
 expect(selectExitDoor(door,canUse,canUse,no,false,yes)).toBeUndefined();
 expect(selectExitDoor(door,canUse,no,canUse,false,yes)).toBeUndefined();
 expect(selectExitDoor(door,canUse,no,no,false,no)).toBeUndefined();
 expect(selectExitDoor(door,no,no,no,false,yes)).toBeUndefined();
 expect(selectExitDoor(door,canUse,yes,yes,true,yes)).toBe(other%2?other:undefined);
});

const door={x:1.6,y:1,z:0},seat={x:.4,y:0,z:0};
function fixture(ground=true,modelId=492){
 const world=new RAPIER.World({x:0,y:0,z:0});
 worlds.push(world);
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,1,0));
 const bounds={min:[-1,-2,-1],max:[1,2,1]};
 const car={modelId,car:{body,nativeFramePosition:(id:string)=>id==='ped_frontseat'?seat:{...seat,y:-1}},
  assets:{collision:{bounds}},worldPoint:({x,y,z}:typeof seat)=>({x,y:1+z,z:-y})} as unknown as WorldCar;
 world.createCollider(RAPIER.ColliderDesc.cuboid(1,.6,2).setSolverGroups(CAR_SOLVER_GROUPS),body);
 const kinds=new Map<number,ReturnType<ExitSurface>>();
 const box=(x:number,y:number,z:number,dx:number,dy:number,dz:number,kind?:ReturnType<ExitSurface>,group?:number)=>{
  const desc=RAPIER.ColliderDesc.cuboid(dx,dy,dz).setTranslation(x,y,z);
  if(group)desc.setSolverGroups(group);
  const c=world.createCollider(desc);
  kinds.set(c.handle,kind);
  return c;
 };
 if(ground)box(0,-.2,0,10,.2,10,'building');
 const space=new CarExitSpace({world} as Simulation,car,c=>kinds.get(c.handle));
 return {box,body,space,step:()=>world.step()};
}

test.each([
 ['building',undefined,false],['object',undefined,false],['dummy',undefined,true],
 [undefined,PED_SOLVER_GROUPS,true],[undefined,CAR_SOLVER_GROUPS,false]
] as const)('door sphere distinguishes %s / solver group %s', (kind,group,clear)=>{
 const {space,box,step}=fixture();
 box(1.6,1,.32,.03,.05,.02,kind,group);
 step();
 expect(space.clear(1,door)).toBe(clear);
 expect(space.clear(0,{...door,x:-door.x})).toBe(true);
});

test('the seat ray checks buildings and objects, ignoring an intervening vehicle',()=>{
 const {space,box,step}=fixture();
 box(.9,1,0,.04,.2,.2,undefined,CAR_SOLVER_GROUPS);
 step();expect(space.clear(1,door)).toBe(true);
 box(.9,1,0,.04,.2,.2,'object');
 step();expect(space.clear(1,door)).toBe(false);
 expect(space.clear(3,{...door,z:1})).toBe(true);
 expect(space.obstructed(door)).toBe(true);
});
test('a low overhang blocks a door before the head contacts it',()=>{
 const {space,box,step}=fixture();
 box(1.6,1.75,0,.2,.1,.3,'building');
 step();expect(space.clear(1,door)).toBe(true);
 box(1.6,1.55,0,.2,.03,.3,'object');
 step();expect(space.clear(1,door)).toBe(false);
});
test.each([492,417,447,460,539])('support for stepping out of model %i excludes cars and dummies',id=>{
 const {space,box,step}=fixture(false,id);
 box(1.6,0,0,.2,.05,.3,'dummy');
 box(1.6,.2,0,.2,.05,.3,undefined,CAR_SOLVER_GROUPS);
 step();
 expect(space.clear(1,door)).toBe(id!==492);
 expect(space.clear(1,door,true)).toBe(true);
 box(1.6,-2,0,.2,.05,.3,'object');
 step();expect(space.clear(1,door)).toBe(true);
});
test('set-out uses larger spheres than door selection and distinguishes object and vehicle contacts',()=>{
 const {space,box,step}=fixture();
 box(1.6,1.2,.39,.02,.02,.02,'object');
 step();expect(space.obstructed(door)).toBe(false);
 box(1.6,1.2,-.39,.02,.02,.02,undefined,CAR_SOLVER_GROUPS);
 step();expect(space.clear(1,door)).toBe(true);
 expect(space.obstructed(door)).toBe(true);
});
test('forced placement follows the original side, ends, opposite corners, then the roof',()=>{
 const {space,box,step,body}=fixture();
 const order=[...space.placements(1,door,seat)];
 expect(order).toHaveLength(11);
 expect(order.map(p=>[p.x,p.z||0])).toMatchObject([
  [1.6,0],[1.355,0],[1.355,2],[1.355,expect.closeTo(2/3)],[1.355,expect.closeTo(-2/3)],[1.355,-2],
  [0,2.355],[0,-2.355],[-1.355,2],[-1.355,-2],[0,0],
 ]);
 box(1.6,1,0,.45,2,1,'building');
 step();
 const foot=space.forcedFoot(1,door,seat);
 expect(foot).toMatchObject({x:1.355,y:expect.closeTo(.03),z:2});
 expect(body.linvel().y).toBe(-2.5);
});
test('three standing spheres reject an obstacle at head height during forced placement',()=>{
 const {space,box,step}=fixture();
 box(1.6,1.86,0,.01,.02,.01,'object');
 step();
 expect(space.forcedFoot(1,door,seat).x).toBe(1.355);
});
test('exhausting the car candidates uses the higher of two node columns, excluding loose objects',()=>{
 const {space,box,step,body}=fixture();
 box(0,1,0,3,4,3,'building');
 box(5.1,1,-.1,.02,.2,.02,'dummy');
 box(5,1.8,0,.03,.1,.03,'object');
 step();
 const node=vi.fn(()=>({x:5,y:2,z:0}));
 const foot=space.forcedFoot(1,door,seat,node);
 expect(node).toHaveBeenCalledTimes(1);
 expect(foot).toEqual({x:5,y:expect.closeTo(1.23),z:0});
 expect(body.linvel().y).toBe(1);
});
test('an occupied landing is clear for door selection, and a second rider stays on the pavement',()=>{
 const {space,box,step}=fixture();
 box(door.x,.9,0,.25,.9,.25,undefined,PED_SOLVER_GROUPS);
 box(door.x,.6,.7,.2,.6,.15,'building');
 step();
 expect(space.clear(1,door)).toBe(true);
 expect(space.ground(door)).toBeCloseTo(0);
 expect(space.occupiedLanding(door)).toBe(true);
 const beside=space.besideWalker({...door,y:.03});
 expect(beside).toMatchObject({x:door.x,y:expect.closeTo(.03),z:-.7});
});
test('inverted doors raise the support and sphere probes half a metre',()=>{
 const {space,body,box,step}=fixture();
 box(door.x,.9,0,.03,.08,.05,'object');
 step();expect(space.clear(1,door)).toBe(false);
 body.setRotation({x:0,y:0,z:1,w:0},true);
 step();expect(space.clear(1,door)).toBe(true);
 box(door.x,1.45,0,.03,.08,.05,'object');
 step();expect(space.clear(1,door)).toBe(false);
});

test('dragged-out ground uses the higher of the origin and the native +X,+Y probe',()=>{
 const {box,step,space}=fixture();
 box(door.x+.1,.16,door.z-.1,.03,.16,.03,'building');
 box(door.x,.3,door.z,.03,.3,.03,'object');
 box(door.x,.4,door.z,.03,.4,.03,'unknown',PED_SOLVER_GROUPS);
 step();
 expect(space.dragGround(door)).toBeCloseTo(.32,4);
});

test('a dragged-out ped can land on a vehicle or dummy and retains his height over a void',()=>{
 const {box,step,space}=fixture(false);
 box(1.6,.25,0,.04,.25,.04,'dummy');
 box(2.6,.3,0,.04,.3,.04,'unknown',CAR_SOLVER_GROUPS);
 step();
 expect(space.dragGround(door)).toBeCloseTo(.5);
 expect(space.dragGround({...door,x:2.6})).toBeCloseTo(.6);
 expect(space.dragGround({...door,x:8})).toBeUndefined();
});
