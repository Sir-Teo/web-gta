import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import type {TrainTrack} from '../src/simulation/nativeTrainTracks';
import {WorldTrain,trainCarriageModel} from '../src/simulation/WorldTrain';
import {Simulation} from '../src/simulation/Simulation';
import {rapierClimbWorld} from '../src/simulation/climbProbe';
import {CLIMB_CLIPS,type ClimbClip} from '../src/ped/nativeClimb';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

async function flatcar(){
 const asset=await aircraftAssets(569),c=new NativeTrainCarriage(trainCarriageModel(asset));
 const sim=new Simulation(),train=new WorldTrain(sim.world,new Scene(),asset,c,{} as TrainTrack);
 onTestFinished(()=>{train.dispose();sim.dispose();});
 sim.respawn={x:2.2,y:c.model.boxMinZ-c.model.suspensionLowerLimit,z:0};
 sim.resetPlayer();sim.player.heading=1.5*Math.PI;sim.player.grounded=true;
 sim.world.step();
 sim.climbWorld=rapierClimbWorld(sim.world,{kind:()=>undefined,source:()=>undefined,climbable:()=>undefined,
  train:body=>body.handle===train.body.handle?c:undefined});
 sim.climbDurations=Object.fromEntries(CLIMB_CLIPS.map(clip=>[clip,.6])) as Record<ClimbClip,number>;
 const step=(jump=false)=>sim.step(1/60,{x:0,y:0,cameraYaw:0,sprint:false,jump,jumpHeld:true});
 return {sim,train,c,step};
}

test('a stationary Freight flatcar can be climbed onto without vaulting over it',async()=>{
 const {sim,train,step}=await flatcar();
 const found=sim.testClimb(true);
 if(!found||found==='invalid')throw new Error('Missing flatcar hold');
 const deck=found.hold.position.z;
 step(true);
 expect(sim.climbing).toBe(true);
 expect(sim.ignoredExitVehicle).toBe(train.body);
 // A vehicle never allows CLIMB_jump_B, even with the far side clear.
 expect(sim.climb!.testForVault({entities:()=>[],contact:()=>undefined,canClimb:()=>true},
  {position:found.hold.position,heading:found.hold.heading})).toBe(false);
 const clips=new Set<ClimbClip>();
 for(let i=0;i<150&&sim.climbing;i++){if(sim.climb?.anim)clips.add(sim.climb.anim.clip);step();}
 expect(sim.player.position.y).toBeCloseTo(deck,4);
 expect(sim.climbsFinished).toBe(1);
 expect(clips.has('CLIMB_jump_B')).toBe(false);
 expect(sim.ignoredExitVehicle).toBeUndefined();
});

test('train holds require a slow start and release only above the speed limit',async()=>{
 const {sim,train,c,step}=await flatcar();
 // Compare the physical XYZ speed, independent of the rail cruise speed.
 c.speed=0;c.moveSpeed=[0,.1,0];
 expect(sim.testClimb(true)).toBeUndefined();
 c.moveSpeed=[0,.099,0];
 expect(sim.testClimb(true)).toMatchObject({entity:{kind:'train'}});
 step(true);
 expect(sim.climbing).toBe(true);
 const y=sim.climb!.hold.position.y;
 c.moveSpeed=[0,.1,0];
 train.body.setTranslation({x:0,y:0,z:-.08},true);
 step();
 expect(sim.climb!.hold.position.y).toBeCloseTo(y+.08,5);
 c.moveSpeed=[0,.099,.02];
 step();
 expect(sim.climbing).toBe(false);
 expect(sim.climbsFinished).toBe(0);
 expect(sim.ignoredExitVehicle).toBeUndefined();
});
