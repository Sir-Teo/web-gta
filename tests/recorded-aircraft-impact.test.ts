import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import type {CarRecordingFrame} from '../src/assets/carRecordings';
import {ScmVehicleRecordings} from '../src/engine/ScmVehicleRecordings';
import {changeCarPlaybackToUseAI,saveOrRetrieveDataForThisFrame,startPlaybackRecordedCar} from '../src/engine/carRecordingPlayback';
import {strongestAircraftVehicleImpact} from '../src/simulation/nativeAircraftImpact';
import {recordingVehicle} from '../src/simulation/recordingBody';
import {sampleAircraftImpactMotion} from '../src/simulation/recordedAircraftImpact';

beforeAll(async()=>{await RAPIER.init();});
const zero={x:0,y:0,z:0},handling={mass:3000,turnMass:5500};
const start:CarRecordingFrame={time:0,velocity:[.25,0,0],position:[0,0,0],right:[1,0,0],top:[0,1,0],
 steer:0,gas:0,brake:0,handbrake:false};

function playback(end:CarRecordingFrame,com=zero){
 const world=new RAPIER.World(zero);
 onTestFinished(()=>world.free());
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setAdditionalMassProperties(handling.mass,com,
  {x:5500,y:5500,z:5500},{...zero,w:1}));
 const shape=world.createCollider(RAPIER.ColliderDesc.ball(1).setDensity(0),body);
 body.recomputeMassPropertiesFromColliders();
 body.setAngvel({x:0,y:3,z:0},true);
 const vehicle={body,recordingSlot:-1};
 const host={recordings:new ScmVehicleRecordings(),frames:()=>[start,end],vehicle:()=>recordingVehicle(vehicle)};
 startPlaybackRecordedCar(host,7,1,false,false);
 host.recordings.setSpeed(7,2);
 saveOrRetrieveDataForThisFrame(host,100);
 return {world,body,shape,host,vehicle};
}

test('a recorded turn uses the restored pose and move speed, including on pause',()=>{
 const {vehicle,body,host}=playback({...start,time:100,velocity:[.75,.5,.25],position:[8,4,6],
  right:[0,1,0],top:[-1,0,0]},{x:1,y:0,z:0});
 const sample=()=>sampleAircraftImpactMotion(body,handling,vehicle.recordingSlot,true);
 const motion=sample()!;
 expect(body.isKinematic()).toBe(true);
 expect(motion).toMatchObject({...handling,move:{x:25,y:6.25,z:-12.5},turn:zero,heavy:true,recorded:true});
 expect(motion.center.x).toBeCloseTo(4+Math.SQRT1_2);
 expect(motion.center.y).toBeCloseTo(3);
 expect(motion.center.z).toBeCloseTo(-2-Math.SQRT1_2);
 host.recordings.setPaused(7,true);
 saveOrRetrieveDataForThisFrame(host,300);
 expect(sample()).toEqual(motion);
 changeCarPlaybackToUseAI(host,7);
 expect(vehicle.recordingSlot).toBe(0);
 expect(body.isDynamic()).toBe(true);
 body.setAngvel({x:0,y:3,z:0},true);
 expect(sample()).toMatchObject({turn:{y:3},recorded:false});
});

test('a direct recording contributes finite mass to a solved impact without being pushed',()=>{
 const {world,body,shape,vehicle}=playback({...start,time:100});
 const aircraft=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(1.98,0,0));
 const hull=world.createCollider(RAPIER.ColliderDesc.ball(1).setMass(1500),aircraft);
 const self=sampleAircraftImpactMotion(aircraft,{mass:1500,turnMass:4000})!;
 const other=sampleAircraftImpactMotion(body,handling,vehicle.recordingSlot)!;
 world.step();
 let intensity:number|undefined;
 world.contactPair(hull,shape,manifold=>{
  intensity=strongestAircraftVehicleImpact(self,other,manifold,{x:1,y:0,z:0},0)?.intensity;
 });
 // Reduced mass of 1000, relative speed .25 native units, elasticity .05.
 expect(intensity).toBeCloseTo(262.5);
 expect(aircraft.linvel().x).toBeGreaterThan(0);
 expect(body.linvel().x).toBe(12.5);
 expect(body.translation().x).toBeCloseTo(12.5*world.timestep);
});

test('only active direct playback admits a kinematic target, including boat handling',()=>{
 const {world,vehicle,body}=playback({...start,time:100});
 const sample=()=>sampleAircraftImpactMotion(body,handling,vehicle.recordingSlot,false,true,true);
 expect(sample()).toMatchObject({mass:3000,turnMass:2750,elasticity:.1,hitWall:true});
 expect(sampleAircraftImpactMotion(body,handling,-1)).toBeUndefined();
 body.setEnabled(false);
 expect(sample()).toBeUndefined();
 body.setEnabled(true);
 body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 expect(sample()).toBeUndefined();
 world.removeRigidBody(body);
 expect(sample()).toBeUndefined();
});
