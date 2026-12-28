import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test,vi} from 'vitest';
import {characterMovement} from '../src/simulation/characterMovement';
import {WorldPedestrians,sidestepDirection} from '../src/simulation/WorldPedestrians';
import {parkedCarEntry} from './carEntryFixture';

// A high jab clears the police car's hood and trunk. Start right against the
// middle of each bumper, where the first steering command alone looks correct.
test.each([1.1,1.52])('DestroyCar walks around a low bumper at %f m/s with either sidestep preference',async walkSpeed=>{
 for(const z of [-2.84,3.27])for(const side of [-1,1] as const){
  const {sim,car}=await parkedCarEntry(596,5);
  const position={x:0,y:5-.7475685,z},state={position,heading:z<0?0:Math.PI};
  const world=sim.world,controller=world.createCharacterController(.025);
  controller.enableAutostep(.3,.2,false);controller.enableSnapToGround(.25);
  const floor=world.createCollider(RAPIER.ColliderDesc.cuboid(8,.2,8).setTranslation(0,position.y-.225,0));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,position.y+.9,z));
  const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body);
  world.step();
  const attacker={
   actor:{player:state},body,collider,vehicleScanner:{entities:[car]},attackMult:1.25,
   stagger:0,meleeCooldown:0,headingChange:10,health:100,walkSpeed,runSpeed:3.5,blocked:0,
   view:{playMeleeReaction:vi.fn(),reactionDuration:()=>1,hasReaction:()=>false},
  };
  const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
   sim,meleeRandom:()=>.25,resolveScriptVehicle:()=>({entity:()=>car}),
  });
  const order={kind:'destroyCar',vehicle:22,melee:true,phase:'first',remaining:0,face:undefined,sidestep:undefined};
  const dt=1/60;
  let gait=0;
  for(let tick=0;tick<600&&car.health===1000;tick++){
   attacker.meleeCooldown=Math.max(0,attacker.meleeCooldown-dt);
   const {dx,dz,speed}=crowd.stepDestroyCar(attacker,order,car,dt,[car]);
   if(order.face)crowd.stepCarBrawl(attacker,order,order.face,dt);
   if(!speed)continue;
   // Advance the actual capsule with the crowd's turn limit, gait and
   // blocked timer, so the test cannot skip a corner by snapping to a door.
   const aim=attacker.blocked>.3?sidestepDirection(dx,dz,order.sidestep??side):{x:dx,z:dz};
   gait+=(speed-gait)*(1-Math.exp(-8*dt));
   const delta=Math.atan2(aim.x,aim.z)-state.heading,turn=attacker.headingChange*Math.PI/180*50*dt;
   state.heading+=Math.max(-turn,Math.min(turn,Math.atan2(Math.sin(delta),Math.cos(delta))));
   const {movement}=characterMovement(controller,collider,{
    x:Math.sin(state.heading)*gait*dt,y:-5*dt,z:Math.cos(state.heading)*gait*dt,
   },c=>c.handle===floor.handle||c.parent()?.handle===car.body.handle);
   attacker.blocked=Math.hypot(movement.x,movement.z)<gait*dt*.2?attacker.blocked+dt:0;
   position.x+=movement.x;position.y+=movement.y;position.z+=movement.z;
   body.setNextKinematicTranslation({...position,y:position.y+.9});
   world.step();
  }
  const context=JSON.stringify({z,side,position});
  expect(car.health,context).toBeLessThan(1000);
  expect(car.lastDamagedBy?.ped,context).toBe(attacker);
  expect(Math.abs(position.x),context).toBeGreaterThan(1);
 }
});
