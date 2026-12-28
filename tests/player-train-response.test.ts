import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {carsStrikePlayer,type TrainStriker} from '../src/simulation/playerCarHit';
import {configureVehicleCollider} from '../src/simulation/solverGroups';
import {vehiclePedContact} from '../src/simulation/vehiclePedContact';

beforeAll(async()=>{await RAPIER.init();});

// A kinematic carriage with the FREIGHT/STREAK handling masses. The
// front or rear face overlaps the player's capsule by 10 cm.
function contact(speed:number,{runner=0,end=1,pinned=false,sideways=0,proof=false,fall=false}={}){
 const sim=new Simulation();
 try{
  sim.placePlayerFeet(0,0,0);
  sim.player.grounded=true;sim.player.health=100;sim.player.armour=0;
  sim.playerStuck=pinned;
  if(fall){sim.knockdown=3;sim.knockdownGetUp=1;}
  if(proof)sim.playerCanBeDamaged=false;
  sim.collisionPush.x=sideways;
  sim.player.verticalSpeed=2;
  const velocity={x:0,z:-runner*end};
  sim.lastMove={hits:[],walk:velocity,velocity};
  const nativeBody={mass:5500,turnMass:65000,boundsMin:{x:-1.5,y:-8,z:-1},boundsMax:{x:1.5,y:8,z:1}};
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased()
   .setTranslation(0,.9,end*8.2).setLinvel(0,0,-speed*end));
  configureVehicleCollider(sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1.5,1,8),body));
  const train:TrainStriker={car:{body},train:true,nativeBody,boundRadius:8.3,occupied:false};
  const raw=vehiclePedContact(body,nativeBody,sim.playerBody.translation(),sim.playerBody.rotation(),{...velocity,y:0});
  const [hit]=carsStrikePlayer(sim,[train]);
  return {raw:raw?.impact.pedIntensity,hit:hit&&{response:hit.response,hurt:hit.hurt},
   health:sim.player.health,events:sim.damageEvents.length,weapon:sim.lastWeaponDamage,
   source:sim.lastDamageSource?.car===train,ignored:sim.ignoredExitVehicle===body,push:sim.collisionPush,vertical:sim.player.verticalSpeed};
 }finally{sim.dispose();}
}

test.each([-1,1])('a train doubles the direct impact only above 10 m/s along the ped normal, end %i',end=>{
 // CJ runs with the train. The relative speed yields a raw impact below
 // the 10-point injury threshold. Only the direct double can hurt him.
 const limit=contact(10,{runner:5,end}),above=contact(10.01,{runner:5,end});
 expect(limit.hit?.response.killWithCar).toBeUndefined();
 expect(limit.hit?.hurt).toBe(false);
 expect(limit.events).toBe(0);
 expect(above.raw).toBeGreaterThan(5);
 expect(above.raw).toBeLessThan(10);
 expect(above.hit?.response.killWithCar).toBeCloseTo(2*above.raw!,4);
 expect(above.hit?.response.event.kind).toBe('hit');
 expect(above.hit?.hurt).toBe(true);
 expect(above.health).toBeCloseTo(100-150*.33,4);
 expect(above).toMatchObject({events:1,weapon:49,source:true});
 expect(above.push.z).toBeCloseTo(-end*10.01*.3,4);
 expect(above.vertical).toBe(0);
});

test('at 9 m/s a train injures standing CJ through the ordinary scanner for 150 base damage',()=>{
 const result=contact(9,{sideways:1.5});
 expect(result.raw).toBeGreaterThan(10);
 expect(result.hit?.response.killWithCar).toBeUndefined();
 expect(result.hit?.response.event.kind).toBe('hit');
 expect(result.hit?.hurt).toBe(true);
 expect(result.health).toBeCloseTo(100-150*.33,4);
 expect(result).toMatchObject({events:1,weapon:49,source:true});
 expect(result.push.z).toBeCloseTo(-2.7,4);
 expect(result.push.x).toBeCloseTo(1.5,4);
 expect(result.vertical).toBe(0);
});

test('a train pinning CJ against a wall clears both sideways and forward speed',()=>{
 const result=contact(12,{pinned:true,sideways:1.5});
 expect(result.hit?.hurt).toBe(true);
 expect(result.events).toBe(1);
 expect(Math.hypot(result.push.x,result.push.z,result.vertical)).toBe(0);
});

test.each([0,-12])('a stopped or departing train at %i m/s does not hit CJ',speed=>{
 const result=contact(speed);
 expect(result.hit).toBeUndefined();
 expect(result).toMatchObject({health:100,events:0,source:false});
});

test('only accepted train damage sets the ignored vehicle',()=>{
 expect(contact(10.01,{runner:5}).ignored).toBe(true);
 expect(contact(10.01,{runner:5,proof:true}).ignored).toBe(false);
 expect(contact(10,{runner:5}).ignored).toBe(false);
});

test.each([2,12])('a direct train at %i m/s during SimpleFall is ignored before the injury threshold',speed=>{
 const result=contact(speed,{fall:true});
 expect(result).toMatchObject({ignored:true,health:100,events:0,source:false});
 expect(result.hit?.hurt).toBe(false);
});
