import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {NativeDrivingAnims} from '../src/simulation/nativeDrivingAnims';

beforeAll(async()=>{await RAPIER.init();});

function setup(){
 const sim=new Simulation();
 onTestFinished(()=>sim.dispose());
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(10,20,30));
 body.setLinvel({x:3,y:0,z:-4},true);
 const state={sim,body,occupied:false,stepVelocity:body.linvel(),pendingExplosion:false,health:1000};
 const leave=vi.fn();
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),state,{modelId:461,
  assets:{vehicle:{type:'bike'},handling:{values:{mass:300,turnMass:500},maxReverseVelocity:-.2}},
  audio:{contactWheels:2},recordingSlot:-1,lastCollisionSeconds:Infinity,
  ambientRider:true,onAmbientRiderLeave:leave,autopilot:{throttle:.4}});
 const boat:WorldBoat=Object.assign(Object.create(WorldBoat.prototype),state,{driving:new NativeDrivingAnims(),
  pilot:{physics:true,cruiseSpeed:14},scriptDriverPresent:true,handling:{values:{mass:2000,collisionDamageMultiplier:1}}});
 return {bike,boat,leave,sim,body};
}

test.each(['bike','boat'] as const)('%s entry seats CJ without spending the pending collision sample',kind=>{
 const vehicles=setup(),{sim,body,bike,boat,leave}=vehicles;
 const ride=vehicles[kind],sample=()=>kind==='boat'?boat['stepVelocity']:bike['stepVelocity'];
 const before=sample();
 ride.finishEnter();
 expect(sample()).toBe(before);
 expect(ride.occupied).toBe(true);
 expect(ride.engineRunning).toBe(true);
 expect(sim.cameraExcludedBody).toBe(body);
 expect(sim.playerCollider.isEnabled()).toBe(false);
 expect(sim.player.position).toEqual({x:10,y:20,z:30});
 expect(sim.playerBody.translation().y).toBeCloseTo(20.9,4);
 expect(sim.player.speed).toBe(kind==='boat'?5:4);
 if(kind==='bike'){
  expect(leave).toHaveBeenCalledOnce();
  expect(bike.autopilot).toBeUndefined();
  expect(bike.mountTimer).toBe(.6);
 }else{
  expect(boat.physicsControlled).toBe(false);
  expect(boat.pilot?.cruiseSpeed).toBe(14);
  expect(boat.driverPose).toBe('car_sit');
 }
});

test.each(['bike','boat'] as const)('%s entry leaves the queued explosion for the main loop exactly once',kind=>{
 const vehicles=setup(),ride=vehicles[kind];
 ride.pendingExplosion=true;
 ride.finishEnter();
 expect(ride.afterStep()).toBe(true);
 vehicles.body.setTranslation({x:15,y:20,z:25},true);
 expect(ride.afterStep()).toBe(false);
 expect(vehicles.sim.player.position).toEqual({x:15,y:20,z:25});
});
