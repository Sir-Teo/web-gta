import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {carsStrikePlayer} from '../src/simulation/playerCarHit';
import {configureVehicleCollider} from '../src/simulation/solverGroups';
import type {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});
const dt=1/60;

function groundedFall(){
 const sim=new Simulation(),{world}=sim;
 onTestFinished(()=>sim.dispose());
 sim.placePlayerFeet(0,.025,0);
 world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
 world.createCollider(RAPIER.ColliderDesc.cuboid(10,2,.5).setTranslation(0,1,-.826));
 world.step();
 sim.knockdown=5;sim.knockdownLie=3;sim.knockdownGetUp=1;
 sim.inheritVehicleExitVelocity({x:0,y:0,z:-2});
 const step=(x=0,z=0)=>sim.step(dt,{x:0,y:0,cameraYaw:0,sprint:false,jump:false,vehicleFall:true,reactionMotion:{x:x*dt,z:z*dt}});
 for(let i=0;i<10;i++)step();
 expect(sim.player.grounded).toBe(true);
 expect(Math.abs(sim.player.jumpMomentum.z)).toBeLessThan(.02);
 return {sim,world,step};
}

test('a second vehicle pinning a fallen rider cannot store its penetration correction as recoil',()=>{
 const {sim,world,step}=groundedFall();
 const p=sim.playerBody.translation();
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z+2.2).setLinvel(0,0,-1));
 configureVehicleCollider(world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,2).setMass(1600),body));
 const nativeBody={mass:1600,turnMass:4000,boundsMin:{x:-1,y:-2,z:-.5},boundsMax:{x:1,y:2,z:.5}};
 const car={car:{body},nativeBody,boundRadius:2.3,occupied:false} as WorldCar;
 const [hit]=carsStrikePlayer(sim,[car]);
 expect(hit.hurt).toBe(false);
 expect(sim.collisionShift.z).toBeCloseTo(-.1,3);
 expect(sim.collisionPush.z).toBeLessThan(0);
 step();
 expect(sim.player.position.z).toBeCloseTo(p.z,2);
 expect(Math.abs(sim.player.jumpMomentum.z)).toBeLessThan(.02);
 world.removeRigidBody(body);
 for(let i=0;i<10;i++)step();
 expect(sim.player.position.z).toBeCloseTo(p.z,2);
});

test('wall contact removes the inward component and preserves travel along the wall',()=>{
 const {sim,step}=groundedFall();
 sim.player.jumpMomentum={x:3,z:-2};
 sim.collisionShift.z=-.1;
 step(3,-2);
 expect(sim.player.jumpMomentum.x).toBeCloseTo(3,1);
 expect(Math.abs(sim.player.jumpMomentum.z)).toBeLessThan(.02);
 expect(sim.player.position.x).toBeCloseTo(3*dt,3);
});

test('an external shove blocked by the wall leaves existing outward speed alone',()=>{
 const {sim,step}=groundedFall();
 sim.player.jumpMomentum={x:0,z:2};
 sim.collisionShift.z=-.1;
 step(0,2);
 expect(sim.player.jumpMomentum.z).toBeCloseTo(2,2);
});
