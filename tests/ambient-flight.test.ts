import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

const pad={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
async function spawn(id:number,heading=0){
 const sim=new Simulation(),scene=new Scene();
 const plane=new WorldPlane(sim,scene,await aircraftAssets(id),{x:0,y:65,z:0},heading-Math.PI/2);
 onTestFinished(()=>{plane.dispose();sim.dispose();});
 const step=()=>{plane.beforeStep(1/60,pad);sim.world.step();plane.afterStep();};
 return {sim,plane,step};
}

test.each([476,511,512,577,592])('generated plane %i starts flying on its course, with gear up',async id=>{
 const {sim,plane,step}=await spawn(id,Math.PI/2);
 const large=id===577||id===592;
 expect(plane.ambientFlight).toBe(false);
 plane.startAmbientFlight(Math.PI/2,55);
 expect(plane).toMatchObject({ambientFlight:true,ambientRange:large?360:150,grounded:false,gearUp:true,engineOn:true});
 expect(plane.planePilot).toMatchObject({mission:36,ai:{heading:Math.PI/2,headingPrev:Math.PI/2,creationHeading:Math.PI/2,
  minAltitude:55,maxAltitude:55,altitude:25}});
 expect(plane.body.linvel()).toMatchObject({x:expect.closeTo(0),y:0,z:expect.closeTo(-100/3,4)});
 expect(plane.nativeBody.sources.size).toBeGreaterThan(0);
 for(const handle of plane.nativeBody.sources.keys())expect(sim.world.getCollider(handle).isEnabled()).toBe(!large);
 for(let i=0;i<65;i++)step();
 expect(plane.planePilot!.ai.altitude).toBe(55);
 expect(plane.body.translation().z).toBeLessThan(-25);
 expect(plane.autopilot?.throttle).toBe(1);
 expect(plane.health).toBe(1000);
});

test('a distant AT-400 stays visible while fading and a player claim hands the body back to the player',async()=>{
 const {sim,plane,step}=await spawn(577);
 plane.body.setTranslation({x:-340,y:220,z:0},true);
 plane.startAmbientFlight(0,228);
 plane.ambientFading=true;step();step();
 expect(plane).toMatchObject({inRenderRange:true,alpha:247});
 plane.finishEnter();
 expect(plane).toMatchObject({occupied:true,ambientFlight:false,ambientRange:0,ambientFading:false});
 expect(plane.planePilot).toBeUndefined();
 expect(plane.autopilot).toBeUndefined();
 for(const handle of plane.nativeBody.sources.keys())expect(sim.world.getCollider(handle).isEnabled()).toBe(true);
 step();step();
 expect(plane.alpha).toBe(255);
});

test.each(['leave vehicle','lose stars'])('a Hydra pursues at three stars until CJ can %s',async reason=>{
 const {sim,plane,step}=await spawn(520);
 const car=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(100,50,0));
 let stars=3;
 sim.playerVehicleBody=()=>car;plane.ambientWanted=()=>stars;
 plane.startAmbientFlight(0,52);step();
 expect(plane).toMatchObject({ambientRange:360,nozzle:0,planePilot:{mission:59,ai:{minAltitude:52,maxAltitude:50}}});
 if(reason==='lose stars')stars=2;else sim.playerVehicleBody=()=>undefined;
 step();
 expect(plane.planePilot).toMatchObject({mission:22,destination:[-6000,10000,500]});
 expect(plane.planePilot!.ai.heading).toBeGreaterThan(Math.PI/2);
});

test('an untargeted ambient Maverick holds the generated heading without joining police response',async()=>{
 const {plane,step}=await spawn(497,Math.PI/4);
 plane.startAmbientFlight(Math.PI/4,57);step();
 expect(plane).toMatchObject({policeHeli:false,ambientRange:255,rotorSpeed:.22,
  heliPilot:{mission:38,cruiseSpeed:50,ai:{minAltitude:57,maxAltitude:57,yaw:expect.closeTo(0,5),pitch:expect.closeTo(-.8,5)}}});
 expect(plane.body.translation().x).toBeGreaterThan(0);
 expect(plane.body.translation().z).toBeLessThan(0);
});

test('mission 39 startles once strictly inside 25 m horizontally and leaves after 50 s',async()=>{
 const {plane}=await spawn(497);
 let x=25;
 const approach=vi.fn();
 plane.startAmbientFlight(0,50,()=>[x,0,10],approach);
 plane.beforeStep(1/60,pad);
 expect(approach).not.toHaveBeenCalled();
 x=24;
 for(let i=1;i<3000;i++)plane.beforeStep(1/60,pad);
 expect(approach).toHaveBeenCalledTimes(1);
 expect(plane.heliPilot).toMatchObject({mission:39,destination:[24,0,10]});
 plane.beforeStep(1/60,pad);
 expect(plane.heliPilot?.mission).toBe(42);
});

test('an invalid target causes immediate departure while a burning ambient helicopter keeps crash control',async()=>{
 const {plane,step}=await spawn(497);
 const approach=vi.fn();
 plane.startAmbientFlight(0,55,()=>undefined,approach);step();
 expect(plane.heliPilot?.mission).toBe(42);
 expect(approach).not.toHaveBeenCalled();
 expect(plane.damage(1000)).toBe(false);
 step();
 expect(plane.heliPilot?.mission).toBe(58);
 expect(plane.crashing).toBe(true);
});

test('a script claim and retask cannot startle the old target or keep the generated pilot after takeover',async()=>{
 const {plane,step}=await spawn(497);
 const approach=vi.fn();
 plane.startAmbientFlight(0,50,()=>[100,0,10],approach);
 plane.ambientFlight=false;
 plane.tellHeliToFollowEntity(()=>[5,0,8],10);step();
 expect(plane.heliPilot).toMatchObject({mission:39,destination:[5,0,8]});
 expect(approach).not.toHaveBeenCalled();
 plane.finishEnter();
 expect(plane.autopilot).toBeUndefined();
 expect(plane.heliPilot).toBeUndefined();
});

test('an ambient Maverick predicts its target for the night beam and loses the light on departure',async()=>{
 const {sim,plane}=await spawn(497);
 let noRain=false,live=true;
 plane.startAmbientFlight(0,50,()=>live?[21,0,8]:undefined,undefined,()=>[3,0,0],()=>noRain);
 // Isolate the six-sample prediction from the airframe moving toward the target.
 for(let i=0;i<181;i++)plane.beforeStep(1/60,pad);
 expect(plane.ambientSearchlight).toMatchObject({target:{x:27,y:0,z:8},intensity:1,illuminated:false});
 sim.timeMinutes=19*60;
 plane.beforeStep(1/60,pad);
 expect(plane.ambientSearchlight?.illuminated).toBe(true);
 noRain=true;plane.beforeStep(1/60,pad);
 expect(plane.ambientSearchlight).toBeUndefined();
 noRain=false;live=false;plane.beforeStep(1/60,pad);
 expect(plane.heliPilot?.mission).toBe(42);
 expect(plane.ambientSearchlight).toBeUndefined();
});

test('a generated Hydra fires a guided missile at the occupied vehicle at the two-second boundary',async()=>{
 const {sim,plane}=await spawn(520);
 const car=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(100,65,0));
 sim.playerVehicleBody=()=>car;plane.ambientWanted=()=>4;
 plane.startAmbientFlight(0,55);plane.beforeStep(1/60,pad);
 const fleet={planes:new Set([plane]),cars:new Set<never>(),boats:new Set<never>()};
 const weapons=new WeaponSystem(sim,()=>undefined,()=>fleet);
 try{
  weapons['nowMs']=1998;
  weapons.tick(.001);
  expect(weapons.projectiles).toHaveLength(0);
  weapons.tick(.001);
  expect(weapons.projectiles).toHaveLength(1);
  expect(weapons.projectiles[0]).toMatchObject({weapon:36,kind:'guided',byPlayer:false,owner:plane.body.handle,target:car.handle});
  expect(weapons.aircraftShots).toBe(2);
 }finally{weapons.dispose();}
});
