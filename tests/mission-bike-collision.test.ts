import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldFleet} from '../src/simulation/WorldFleet';

beforeAll(async()=>{await RAPIER.init();});

function fixture(){
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'mission-bike:');
 onTestFinished(()=>{fleet.dispose();sim.dispose();});
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(12,14,16));
 const align=vi.fn(),ready=vi.fn((_x:number,_z:number)=>false);
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),{
  body,car:{body},assets:{vehicle:{type:'bike'}},recordingSlot:-1,missionCar:true,placeOnRoadProperly:align,
 });
 fleet.scriptGroundReady=ready;
 return {sim,fleet,bike,body,align,ready,wait:(state:boolean)=>fleet.setScriptBikeCollisionWait(bike,state)};
}

test('0587 cancels an explicit-Z bike wait and can re-arm it at the current position',()=>{
 const {bike,body,align,ready,wait}=fixture();
 wait(true);
 expect(body.isEnabled()).toBe(false);
 expect(bike.settleSpawnGround?.()).toBe(false);
 expect(ready).toHaveBeenCalledWith(12,16);
 wait(false);
 expect(bike.settleSpawnGround).toBeUndefined();
 expect(align).not.toHaveBeenCalled();
 body.setTranslation({x:42,y:8,z:24},true);
 wait(true);
 expect(bike.settleSpawnGround?.()).toBe(false);
 expect(ready).toHaveBeenLastCalledWith(42,24);
 // SET_CAR_HEADING does not supersede the placement.
 body.setRotation({x:0,y:1,z:0,w:0},true);
 ready.mockReturnValue(true);
 expect(bike.settleSpawnGround?.()).toBe(true);
 expect(bike.settleSpawnGround).toBeUndefined();
 expect(align).toHaveBeenCalledTimes(1);
});

test('a teleport supersedes an outstanding bike probe without snapping back',()=>{
 const {bike,body,align,wait}=fixture();
 wait(true);
 const destination={x:30,y:40,z:50};
 body.setTranslation(destination,true);
 expect(bike.settleSpawnGround?.()).toBe(true);
 expect(bike.settleSpawnGround).toBeUndefined();
 expect(body.translation()).toMatchObject(destination);
 expect(align).not.toHaveBeenCalled();
});

test.each(['frozen','recorded','kinematic'])('0587 does not align a bike with a %s pose',mode=>{
 const {bike,body,align,ready,wait}=fixture();
 wait(true);
 expect(bike.settleSpawnGround?.()).toBe(false);
 if(mode==='frozen')bike.frozen=true;
 if(mode==='recorded')bike.recordingSlot=0;
 if(mode==='kinematic')body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 ready.mockReturnValue(true);
 expect(bike.settleSpawnGround?.()).toBe(true);
 expect(align).not.toHaveBeenCalled();
});

test('0587 leaves a replacement −100 ground lookup in charge until terrain arrives',()=>{
 const {sim,fleet,bike,body,align,ready,wait}=fixture();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2,.5,2).setTranslation(12,5.5,16));
 sim.world.step();
 wait(true);
 // A newer teleport to ground height replaces the cancellable spawn wait.
 fleet.deferScriptVehicleGround(bike,.75);
 const mandatory=bike.settleSpawnGround;
 wait(false);
 expect(bike.settleSpawnGround).toBe(mandatory);
 expect(bike.settleSpawnGround?.()).toBe(false);
 wait(true);
 expect(bike.settleSpawnGround).toBe(mandatory);
 ready.mockReturnValue(true);
 expect(bike.settleSpawnGround?.()).toBe(true);
 expect(body.translation().y).toBeCloseTo(6.75,3);
 expect(fleet.lastClear?.center.y).toBeCloseTo(6.75,3);
 expect(align).not.toHaveBeenCalled();
});
