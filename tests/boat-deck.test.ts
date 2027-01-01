import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Scene,Vector3} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {BoatApproach} from '../src/simulation/BoatApproach';
import {boatCruiseLimit} from '../src/simulation/boatRoutes';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const {supplements}=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));

async function setup(id:number){
 const assets=await aircraftAssets(id);
 const sim=new Simulation();
 sim.placePlayerFeet(20,1,0);
 const boat=new WorldBoat(sim,new Scene(),{...assets,supplements},{x:0,y:0,z:0});
 onTestFinished(()=>{boat.dispose();sim.dispose();});
 boat.waterLevel=()=>0;
 boat.inWater=true;
 sim.refreshCollisionQueries();
 return {sim,boat};
}

test.each([430,446,452,453,454,472,473,484,493,595])('leave a level hull at the wheel, model %i',async id=>{
 const {sim,boat}=await setup(id);
 boat.finishEnter();
 const spot=boat.helmExit()?.foot;
 expect(spot).toBeDefined();
 boat.body.setLinvel({x:3,y:1,z:-4},true);
 expect(boat.interact()).toBe('On foot');
 expect(sim.player.position).toEqual(spot);
 expect(sim.player.heading).toBe(boat.heading());
 expect(sim.player.grounded).toBe(true);
 expect(sim.player.speed).toBeCloseTo(4.5);
 expect(sim.player.verticalSpeed).toBeCloseTo(-4.1);
 expect(sim.player.jumpMomentum).toEqual({x:2.7,z:-3.6});
 expect(sim.exitCarriesSpeed).toBe(true);
 expect(sim.standingOnBody()?.body.handle).toBe(boat.body.handle);
});

test('a narrow gap between treads supports the capsule, an edge or a steep step does not',async()=>{
 const {sim,boat}=await setup(446);
 // Two treads, each 8 cm beyond the centre ray, well above the roof.
 const point={x:0,y:5,z:0};
 const tread=(z:number,y:number)=>sim.world.createCollider(
  RAPIER.ColliderDesc.cuboid(.3,.05,.1).setTranslation(0,y-.05,z),boat.body);
 tread(-.18,4.88);
 sim.refreshCollisionQueries();
 expect(boat.deckSupport(point)).toBeUndefined();
 const back=tread(.18,5.12);
 sim.refreshCollisionQueries();
 expect(boat.deckSupport(point)).toBeCloseTo(5.12);
 back.setTranslationWrtParent({x:0,y:5.26,z:.18});
 sim.refreshCollisionQueries();
 expect(boat.deckSupport(point)).toBeUndefined();
});

test('the Speeder needs the astern nudge and a blocked fallback goes overboard',async()=>{
 const {sim,boat}=await setup(452);
 const s=boat.seat()!,spot=boat.helmExit()!.foot;
 expect(spot.z).toBeCloseTo(-s.y+.3);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.45,.45,.45).setTranslation(spot.x,spot.y+1,spot.z));
 sim.refreshCollisionQueries();
 expect(boat.helmExit()).toBeUndefined();
 boat.finishEnter();
 boat.body.setLinvel({x:4,y:1,z:-3},true);
 boat.body.setAngvel({x:.2,y:.3,z:.4},true);
 expect(boat.interact()).toBe('Swimming');
 expect(sim.player.position.x).toBeCloseTo(boat.nativeBody.boundsMin.x-.355);
 expect(sim.player.position.z).toBeCloseTo(-s.y);
 expect(boat.body.linvel()).toMatchObject({x:0,y:-2.5,z:0});
 expect(boat.body.angvel()).toMatchObject({x:0,y:0,z:0});
 expect(sim.player.grounded).toBe(false);
 expect(sim.exitCarriesSpeed).toBe(false);
});

test('a 50 cm gap to a slower Reefer can put its centre outside the original 14 m scan',async()=>{
 const {boat:lead}=await setup(453);
 for(const id of [446,452,453,454,472,473,484,493]){
  const {boat:h}=await setup(id);
  const distance=h.nativeBody.boundsMax.y-lead.nativeBody.boundsMin.y+.5;
  const speed=(yaw:number,pitch=0)=>{
   const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw);
   const f=new Vector3(0,0,-1).applyQuaternion(turn);
   lead.body.setTranslation(f.clone().multiplyScalar(distance),true);
   lead.body.setLinvel(f.clone().multiplyScalar(.1),true);
   lead.body.setRotation(turn,true);
   h.body.setRotation(turn.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),pitch)),true);
   return boatCruiseLimit(h,new Set([h,lead]),20);
  };
  expect(speed(0),String(id)).toBe([446,454,484,493].includes(id)?20:0);
  expect(speed(Math.PI/4),String(id)).toBe(0);
  // The projected forward line falls more than 3 m below the bound centre.
  expect(speed(Math.PI/4,-.2),String(id)).toBe(20);
 }
});

test.each([[446,6],[453,6],[446,12],[453,12]])('approach follows a coasting hull through the final clip, model %i at %i m/s',async(id,speed)=>{
 const {sim,boat}=await setup(id);
 const dt=1/60;
 boat.finishEnter();
 for(let i=0;i<210;i++){
  boat.beforeStep(dt);
  sim.stepRiding(dt,false);
  boat.afterStep();
 }
 const s=boat.seat()!,q=boat.body.rotation();
 const p=new Vector3(s.x,s.z,2-s.y).applyQuaternion(q as Quaternion).add(boat.body.translation());
 const hit=sim.world.castRay(new RAPIER.Ray({...p,y:p.y+3},{x:0,y:-1,z:0}),10,true,
  undefined,undefined,sim.playerCollider,undefined,c=>c.parent()?.handle===boat.body.handle);
 expect(hit).toBeTruthy();
 boat.finishExit({x:p.x,y:p.y+3-hit!.timeOfImpact+.025,z:p.z});
 boat.body.setLinvel({x:0,y:0,z:-speed},true);
 const start=boat.body.translation().z,task=new BoatApproach(boat);
 const input={x:0,y:0,cameraYaw:0,sprint:false,jump:false};
 for(let i=0;i<360&&!boat.occupied;i++){
  const deckCarry=boat.supportHelmWalk();
  const move=task.step(dt,sim.player,input,.8);
  if(!move)break;
  boat.beforeStep(dt);
  sim.step(dt,{...input,...move,deckCarry});
  boat.afterStep();
 }
 expect(boat.occupied).toBe(true);
 expect(start-boat.body.translation().z).toBeGreaterThan(2);
});

test('a capsized boat tries straight down and skips the standing impulse after a blocked exit',async()=>{
 const {sim,boat}=await setup(446);
 boat.body.setRotation({x:1,y:0,z:0,w:0},true);
 boat.body.setTranslation({x:0,y:-1,z:0},true);
 sim.refreshCollisionQueries();
 boat.finishEnter();
 boat.beforeStep(1/60);
 expect(boat.occupantsUnderwater).toBe(true);
 const first=boat.helmExit();
 expect(first?.standing).toBe(true);
 const at=first!.foot;
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.05,.2).setTranslation(at.x,at.y+1.75,at.z));
 sim.refreshCollisionQueries();
 const second=boat.helmExit();
 expect(second).toEqual({foot:{...at,y:at.y-.3},standing:false});
 expect(boat.interact()).toBe('Swimming');
 expect(sim.player.position).toEqual(second!.foot);
 expect(sim.player.grounded).toBe(false);
 expect(sim.exitCarriesSpeed).toBe(false);
});


test('a blocked port exit checks the stern first and can land on a quay',async()=>{
 const {sim,boat}=await setup(453);
 const seat=boat.seat()!,at=boat.helmExit()!.foot;
 const side=boat.nativeBody.boundsMin.x-.355;
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5).setTranslation(at.x,at.y+1,at.z));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.5,.5).setTranslation(side,at.y+1,-seat.y));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.25,1).setTranslation(side,-.45,-boat.nativeBody.boundsMin.y));
 sim.refreshCollisionQueries();
 expect(boat.helmExit()).toBeUndefined();
 boat.finishEnter();
 expect(boat.interact()).toBe('On foot');
 expect(sim.player.position.x).toBeCloseTo(side);
 expect(sim.player.position.z).toBeCloseTo(-boat.nativeBody.boundsMin.y);
 expect(sim.player.position.y).toBeCloseTo(-.17);
 expect(sim.player.grounded).toBe(true);
 expect(sim.exitCarriesSpeed).toBe(false);
});

test('with all hull positions blocked, use the closest exit node and lift the boat',async()=>{
 const {sim,boat}=await setup(453);
 sim.nearestExitNode=()=>({x:20,y:2,z:5});
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(12,5,12));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,1).setTranslation(20,.5,5));
 sim.refreshCollisionQueries();
 boat.finishEnter();
 boat.body.setAngvel({x:.2,y:.3,z:.4},true);
 expect(boat.interact()).toBe('On foot');
 expect(sim.player.position).toEqual({x:20,y:1.03,z:5});
 expect(boat.body.linvel()).toMatchObject({x:0,y:1,z:0});
 expect(boat.body.angvel()).toMatchObject({x:0,y:0,z:0});
});
