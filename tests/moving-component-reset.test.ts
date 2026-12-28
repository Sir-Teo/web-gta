import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {SimulationWorld} from '../src/simulation/SimulationWorld';
import {WorldCar} from '../src/simulation/WorldCar';
import {NativeMovingComponent} from '../src/simulation/nativeMovingComponent';
import {HANDLING_HYDRAULIC_NONE} from '../src/vehicle/nativeHydraulics';

beforeAll(async()=>{await RAPIER.init();});

test.each([443,486,406,530])('09FE on model %i leaves stationary collision geometry unable to push a prop',modelId=>{
 const world=new SimulationWorld({x:0,y:0,z:0});
 try{
  // A held chassis and a single surface-65 sphere at the rising end of the part.
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const surface={material:65},center=[0,modelId===443?-2:2,2];
  const part=world.createCollider(RAPIER.ColliderDesc.ball(.5).setTranslation(0,2,-center[1]),body);
  const sources=new Map([[part.handle,{kind:'sphere',surface,index:0}]]);
  const collision={spheres:[{center,surface,radius:.5}],mesh:{materials:[]},bounds:{min:[-3,-3,-3],max:[3,3,3]}};
  const model={frames:[{name:'misc_a',matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,2,1]}]};
  const object=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
  const prop=world.createCollider(RAPIER.ColliderDesc.ball(.5).setMass(100),object);
  const movingComponent=new NativeMovingComponent(modelId,()=>!!world.specialCollision.acquire(body));
  const noop=()=>{},pad={stick:{upDown:0}};
  const carrier=modelId===406||modelId===530;
  const loadAngles:number[][]=[];
  const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
   modelId,pad,missionCar:true,mass:10000,turnMass:10000,movingComponent,lastComponentAngle:0,lastLoadAngle:0,
   sim:{world,playerCollider:{handle:-1},gamePlaying:()=>true},car:{body,sources,setFrameBasis:noop,restoreSuspensionLines:noop},
   assets:{model,collision,handling:{values:{handlingFlags:HANDLING_HYDRAULIC_NONE}}},
   propFor:()=>({mass:100,turnMass:100,elasticity:0,state:{destroyed:false},effect:0}),
   loadObjectFor:carrier?()=>({mass:100,turnMass:100,elasticity:0,damageLoad:()=>true}):undefined,
   vehicleLoads:carrier?{size:1,has:()=>false,
    step:(_:unknown,{previous,angle}:{previous:number;angle:number})=>loadAngles.push([previous,angle]),
   }:undefined,
   stepPairs:[],clumpAlpha:{step:noop},debris:{step:noop,sync:noop},collisions:noop,collisionDamage:noop,
   upsideDownDamage:noop,processComponents:noop,
  });
  // Start each measurement at rest so an earlier impulse cannot carry
  // the probe away from the part.
  const tick=(fraction:number,stick?:number)=>{
   car.occupied=stick!==undefined;
   pad.stick.upDown=stick??0;
   car.controlMovingComponent(fraction);
   car.occupied=false;
   const at=part.translationWrtParent()!;
   object.setTranslation({x:at.x,y:at.y+1,z:at.z},true);
   object.setLinvel({x:0,y:0,z:0},true);
   world.step();
   expect(part.contactCollider(prop,.001)).toBeTruthy();
   expect(object.linvel().y).toBeCloseTo(0,5);
   car.afterStep(1/60);
   return object.linvel().y;
  };
  car.fitHydraulics();
  expect(tick(0)).toBeCloseTo(0,5);
  const firstLift=tick(.02);
  expect(firstLift).toBeGreaterThan(.1);
  const raised=part.translation();
  expect(car.resetHydraulics()).toBe(true);
  expect(movingComponent.angle).toBe(0);
  for(let i=0;i<3;i++){
   expect(tick(-1,modelId===530?0:undefined)).toBeCloseTo(0,5);
   expect(part.translation()).toEqual(raised);
   expect(car.movingContactFrame(1/60)).toBeUndefined();
  }
  // Physical angles go 0 → 50 → 100, even though the displayed angle reset.
  expect(tick(.04)).toBeCloseTo(firstLift,2);
  // Carried objects instead track the displayed pose for release checks.
  if(carrier)expect(loadAngles).toEqual([[0,0],[0,50],[50,0],[0,0],[0,0],[0,100]]);
  if(modelId===530){
   expect(tick(-1,-96)).toBeCloseTo(0,5);
   expect(movingComponent.angle).toBe(88);
   expect(tick(-1,96)).toBeGreaterThan(0);
   expect(movingComponent.angle).toBe(94);
   expect(tick(-1,0)).toBeCloseTo(0,5);
  }
  // Removing the kit restores stock geometry and frees its special
  // collision slot. The nonzero display angle cannot power that geometry.
  car.removeHydraulics();
  expect(world.specialCollision.inUse).toBe(false);
  expect(movingComponent.angle).toBeGreaterThan(0);
  for(let i=0;i<3;i++){
   expect(tick(-1)).toBeCloseTo(0,5);
   expect(car.movingContactFrame(1/60)).toBeUndefined();
  }
 }finally{world.free();}
});
