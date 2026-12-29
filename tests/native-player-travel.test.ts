import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {ScmStats} from '../src/engine/ScmGameState';
import {Simulation} from '../src/simulation/Simulation';
import {finishTravelFrame} from '../src/simulation/nativePlayerTravel';
import {VehicleFrameMotion} from '../src/simulation/vehicleFrameMotion';

beforeAll(async()=>{await RAPIER.init();});
const controls={x:0,y:0,jump:false,sprint:false,cameraYaw:0};
function setup(){
 const sim=new Simulation(),motion=new VehicleFrameMotion(),stats=new ScmStats();
 onTestFinished(()=>sim.dispose());
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const ride={body,modelId:560,modelFlags:0x2800};
 sim.beforeWorldStep=()=>{motion.capture(sim.playerBody);motion.capture(body);};
 sim.afterWorldStep=()=>motion.endStep();
 const finish=(seated=false,walkX=0,waterSprint=false)=>finishTravelFrame(motion,stats,50/30,seated?ride:undefined,{
  body:sim.playerBody,jetPack:!!sim.jetPack,swimming:sim.player.swimming,swimBlend:sim.player.swimBlend,walkX,waterSprint});
 const warp=(x:number,y:number)=>{
  sim.player.position={x,y,z:0};sim.player.grounded=false;
  sim.playerBody.setTranslation({x,y:y+.9,z:0},true);
  sim.playerBody.setNextKinematicTranslation({x,y:y+.9,z:0});
 };
 return {sim,motion,stats,body,finish,warp};
}

test('the final occupied frame survives an immediate exit and script warps add no distance',()=>{
 const {sim,motion,stats,body,finish,warp}=setup();
 body.setNextKinematicTranslation({x:3,y:0,z:0});sim.stepRiding(1/60,false);
 body.setNextKinematicTranslation({x:3,y:4,z:0});sim.stepRiding(1/60,false);
 expect(motion.distance(body)).toBe(0);
 finish(true);
 expect([stats.get(4),stats.get(3)]).toEqual([5,0]);
 warp(200,60);sim.step(1/60,controls);
 warp(900,60);sim.step(1/60,controls);finish();
 expect(stats.get(4)).toBe(5);
 expect(stats.get(3)).toBeGreaterThan(0);
 expect(stats.get(3)).toBeLessThan(.1);
});

test('a moving jetpack earns time alone, holding perfectly still earns none',()=>{
 const {sim,stats,finish,warp}=setup();
 warp(0,60);sim.startJetPack();
 sim.playerFrozen=true;
 sim.step(1/60,controls);sim.step(1/60,controls);finish();
 expect(stats.get(173)).toBe(0);
 sim.playerFrozen=false;
 for(let i=0;i<2;i++)sim.step(1/60,{...controls,jetPackInput:{accelerate:true,brake:false}});
 finish();
 expect([stats.get(173),stats.get(3)]).toEqual([26,0]);
});

test.each([
 [0,false,.5,false],[.007,false,0,false],[-1/128,false,0,true],[0,true,0,true],[0,false,.5001,true],
] as const)('swim drift at walk %f, sprint %s, blend %f',(x,sprint,blend,counts)=>{
 const {sim,stats,motion,finish,warp}=setup();
 warp(0,-.5);sim.player.swimming=true;sim.player.swimState=1;sim.player.swimBlend=blend;
 for(let i=0;i<2;i++)sim.step(1/60,{...controls,swimWater:0,animationMotion:{x:0,z:.1},animationMotionSpace:'world'});
 finish(false,x,sprint);
 const distance=motion.distance(sim.playerBody);
 expect(distance).toBeGreaterThan(0);
 expect([stats.get(3),stats.get(26)]).toEqual([0,counts?distance:0]);
});
