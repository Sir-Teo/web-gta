import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {PerspectiveCamera,Scene} from 'three';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldCar} from '../src/simulation/WorldCar';
import {Skidmarks} from '../src/render/Skidmarks';

beforeAll(async()=>{await RAPIER.init();});
const road={skidMark:()=>'DEFAULT',water:()=>false};
const line=(x:number,y:number)=>({x,y,z:.2,length:.8});

test('a recorded motorcycle tests the trailing line first and offsets the mark with lean without affecting velocity',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 const skids=new Skidmarks(new Scene()),camera=new PerspectiveCamera();
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased().setTranslation(0,.4,0));
  const support=(z:number)=>world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,.1).setTranslation(0,-.5,z));
  support(.5);const trailing=support(.9);
  const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),{sim:{world},body,modelId:461,
   suspensionLines:[line(0,.9),line(0,.5),line(0,-.5),line(0,-.9)],bicycleRays:[],
   assets:{vehicle:{type:'bike'},collision:{bounds:{min:[-1,-1,-.5]}}},audio:{burst:[false,false]},lean:Math.PI/6});
  world.step();
  body.setLinvel({x:0,y:0,z:-9},true);
  const speed=body.linvel();
  const draw=()=>{
   skids.clear();skids.layBike(bike,0,road,camera);
   return skids.marks.marks.filter(m=>m.active);
  };
  bike.alwaysSkidMarks=false;expect(draw()).toHaveLength(0);
  bike.alwaysSkidMarks=true;
  const on=draw();expect(on).toHaveLength(1);
  expect(on[0].id).toBe(1);
  expect(on[0].positions[0]).toBeCloseTo(-.2);
  expect(on[0].positions[1]).toBeCloseTo(-.9);
  expect(on[0].positions[2]).toBeCloseTo(0);
  expect(body.linvel()).toEqual(speed);
  bike.audio.burst[1]=true;expect(draw()).toHaveLength(0);
  bike.audio.burst[1]=false;bike.inWater=true;bike.waterLevel=()=>.1;
  expect(draw()).toHaveLength(0);
  bike.inWater=false;
  world.removeCollider(trailing,false);
  expect(draw()[0].positions[1]).toBeCloseTo(-.5);
  body.setTranslation({x:0,y:3,z:0},true);
  expect(draw()).toHaveLength(0);
 }finally{world.free();skids.dispose();}
});

test('a recorded car replaces stale tyre states with live rear contacts only when 07EE is on',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 const skids=new Skidmarks(new Scene()),camera=new PerspectiveCamera();
 try{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased().setTranslation(0,.4,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(2,.5,2).setTranslation(0,-.5,0));
  world.step();body.setLinvel({x:0,y:0,z:-9},true);
  const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{sim:{world},recordingSlot:0,
   car:{body,skidmarkLine:(wheel:string)=>({start:line(wheel.endsWith('Left')?-1:1,-1),lineLength:.8})},
   assets:{vehicle:{rearWheelSize:.7},handling:{values:{handlingFlags:0}}},
   audio:{states:Array(4).fill('fixed'),counts:[1,1,1,1]},damageState:{wheels:[0,0,0,0]},
   wheelGround:Array(4).fill({x:40,y:40,z:0,material:1}),wheelBlood:Array(4).fill(false)});
  skids.lay(car,0,road,camera);expect(skids.snapshot().marks).toBe(0);
  car.alwaysSkidMarks=true;skids.lay(car,20,road,camera);
  expect(skids.marks.marks.filter(m=>m.active).map(m=>[m.id,m.positions[0],m.positions[1]])).toEqual([[1,-1,-1],[3,1,-1]]);
 }finally{world.free();skids.dispose();}
});
