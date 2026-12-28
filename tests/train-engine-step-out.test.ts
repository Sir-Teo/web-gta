import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readVehicleAnimGroups} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {NativeTrainCarriage,setTrainCruiseSpeed} from '../src/simulation/nativeTrain';
import {TrainCabExit} from '../src/simulation/nativeTrainCab';
import {readTrainTrack} from '../src/simulation/nativeTrainTracks';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {trainCarriageModel,WorldTrain} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const groups=readVehicleAnimGroups(readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','latin1')).supplements);
const track=readTrainTrack(readFileSync('public/play/world/files/data/paths/tracks.dat','utf8'));
const clips=new VehicleAnimationLibrary('');
beforeAll(async()=>{
 await RAPIER.init();
 const pack=readIfp(await publishedArchiveEntry('truck.ifp'));
 clips['blocks'].set('truck',new Map(pack.animations.map(a=>[a.name.toLowerCase(),a])));
});

async function aboard(id:number){
 const scene=new Scene(),sim=new Simulation(),fleet=new WorldFleet(sim,scene,{} as never,undefined,'train-step-out:');
 onTestFinished(()=>{fleet.dispose();sim.dispose();});
 const model=await aircraftAssets(id),asset={...model,animGroup:groups.get(model.handling.values.animationGroup)};
 const c=new NativeTrainCarriage(trainCarriageModel(asset));
 c.isFront=c.isLast=true;
 c.nodeIndex=119;c.railDistance=track.nodes[c.nodeIndex].distance;
 c.processControl([track],1,60000,3);
 c.moveSpeed=[0,0,0];c.turnSpeed=0;
 const train=new WorldTrain(sim.world,scene,asset,c,track);
 fleet.trains.add(train);fleet['trainOf'].set(c,train);fleet['loadedTracks']=[track];
 fleet.trainClips=clips;
 expect(fleet.boardTrain(train,true)).toBe(true);
 const panel=(side:'l'|'r')=>train.root.getObjectByName(`door_${side}f_dummy`)!.matrix;
 function seated(value:boolean){
  expect(fleet.occupiedTrain).toBe(value?train:undefined);
  expect(train.occupied).toBe(value);
  expect(sim.playerCollider.isEnabled()).toBe(!value);
  expect(sim.cameraExcludedBody).toBe(value?train.body:undefined);
 }
 return {fleet,train,sim,panel,seated};
}

test.each([537,538])('engine %i retains CJ until the outside close ends, moving only the left panel',async id=>{
 const {fleet,train,sim,panel,seated}=await aboard(id),right=panel('r').clone();
 const exit=fleet.beginTrainExit(false)!;
 expect(exit.pose().key).toBe('truck_getout_lhs');
 const foot=train.doorFoot(sim.world,exit.doorPoint());
 fleet.stepTrainExit(exit.pose().clip.duration,false);
 seated(true);
 expect(exit.pose().key).toBe('truck_close_lhs');
 expect(panel('l').elements[1]).toBeCloseTo(-Math.sin(.4*Math.PI));
 expect(panel('r')).toEqual(right);
 fleet.stepTrainExit(exit.pose().clip.duration-1/60,false);
 seated(true);
 fleet.stepTrainExit(1/60,false);
 seated(false);
 expect(train.cabExit).toBeUndefined();
 expect(sim.player.position).toEqual(foot);
 expect(panel('l').elements[1]).toBeCloseTo(0);
 expect(panel('r')).toEqual(right);
});

test('a blocked Freight left door sends CJ right, with movement skipping only the close',async()=>{
 const {fleet,train,sim,panel,seated}=await aboard(537),left=panel('l').clone();
 const p=train.doorFoot(sim.world,TrainCabExit.create(train,clips)!.doorPoint());
 // Intersect the side of the standing capsule without raising the floor under its centre ray.
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.35,.2).setTranslation(p.x+.32,p.y+.95,p.z));
 sim.world.step();
 const exit=fleet.beginTrainExit(false)!;
 expect(exit.pose().key).toBe('truck_getout_rhs');
 fleet.stepTrainExit(exit.pose().clip.duration-1/60,true);
 seated(true);
 fleet.stepTrainExit(1/60,true);
 seated(false);
 expect(train.cabExit).toBeUndefined();
 expect(sim.player.position).toEqual(train.doorFoot(sim.world,exit.doorPoint()));
 expect(panel('r').elements[1]).toBeCloseTo(Math.sin(.4*Math.PI));
 expect(panel('l')).toEqual(left);
});

test.each([0,255])('the Freight resumes cruise during get-out with brake input %i',async brake=>{
 const {fleet,train,seated}=await aboard(537),c=train.carriage;
 setTrainCruiseSpeed(c,20);
 fleet.stepTrains(1,60000,3,{accelerate:0,brake:0});
 expect(c.speed).toBe(0);
 const exit=fleet.beginTrainExit(false)!;
 fleet.stepTrains(1,60020,3,{accelerate:0,brake});
 fleet.stepTrainExit(.02,false);
 seated(true);
 expect(exit.phase).toBe('getOut');
 expect(c.padBrake).toBe(0);
 expect(c.speed).toBeGreaterThan(0);
});

test.each(['warp','derailment'])('%s cancels an open Streak exit without a late set-out',async reason=>{
 const {fleet,train,panel,seated,sim}=await aboard(538);
 const exit=fleet.beginTrainExit(false)!;
 fleet.stepTrainExit(exit.pose().clip.duration,false);
 expect(panel('l').elements[1]).toBeLessThan(0);
 const at={x:40,y:3,z:-15};
 if(reason==='warp')fleet.leaveTrain(at);
 else train.derail();
 fleet.stepTrainExit(1/60,false);
 expect(train.cabExit).toBeUndefined();
 expect(panel('l').elements[1]).toBeCloseTo(0);
 fleet.stepTrainExit(2,false);
 seated(reason!=='warp');
 if(reason==='warp')expect(sim.player.position).toEqual(at);
});

test.each(['post','gap'] as const)('the moving Freight checks the landing again at a crossing with a %s',async hazard=>{
 const {fleet,train,sim,seated}=await aboard(537),world=sim.world;
 const start=train.doorFoot(world,TrainCabExit.create(train,clips)!.doorPoint());
 // From node 119 the left door moves about (-.66,+1.79) in XZ during
 // get-out and close. Place a static crossing ahead of it before CJ starts.
 const crossingZ=start.z+1.8;
 if(hazard==='post'){
  world.createCollider(RAPIER.ColliderDesc.cuboid(8,.25,8).setTranslation(start.x,start.y-.25,crossingZ));
  // Clip the side of CJ's capsule without intercepting the central ground ray.
  world.createCollider(RAPIER.ColliderDesc.cuboid(.15,.8,.15).setTranslation(start.x-.3,start.y+.8,crossingZ));
 }else{
  // Half-metre gap with a walkable platform on each side.
  for(const sign of [-1,1])world.createCollider(RAPIER.ColliderDesc.cuboid(8,.25,4)
   .setTranslation(start.x,start.y-.25,crossingZ+sign*4.25));
 }
 const ground=(p:typeof start)=>world.castRay(new RAPIER.Ray({...p,y:p.y+.5},{x:0,y:-1,z:0}),5,true,
  RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
 // Lift the actual player capsule just clear of its supporting surface.
 const blocked=(p:typeof start)=>!!world.intersectionWithShape({...p,y:p.y+.925},{x:0,y:0,z:0,w:1},
  sim.playerCollider.shape,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,sim.playerCollider);
 world.step();
 expect(ground(start)?.timeOfImpact).toBeCloseTo(.5,3);
 expect(blocked(start)).toBe(false);
 setTrainCruiseSpeed(train.carriage,20);
 const exit=fleet.beginTrainExit(false)!;
 expect(exit.side).toBe('left');
 // The locomotive returns to timetable control before CJ finishes 806.
 // Follow the actual track up to the last frame before set-out.
 const dt=1/60;
 for(let tick=1;tick<=300;tick++){
  fleet.stepTrains(50*dt,60000+tick*1000*dt,3);
  world.step();
  if(exit.phase==='closeOutside'&&exit.elapsed+dt+1e-6>=exit.pose().clip.duration)break;
  fleet.stepTrainExit(dt,false);
 }
 seated(true);
 expect(exit.phase).toBe('closeOutside');
 const p=train.doorFoot(world,exit.doorPoint());
 expect(p.z-start.z).toBeGreaterThan(1.5);
 if(hazard==='post'){
  expect(ground(p)?.timeOfImpact).toBeCloseTo(.5,3);
  expect(blocked(p)).toBe(true);
 }else expect(ground(p)).toBeNull();
 fleet.stepTrainExit(dt,false);
 seated(false);
 expect(ground(sim.player.position)?.timeOfImpact).toBeCloseTo(.5,3);
 expect(blocked(sim.player.position)).toBe(false);
});
