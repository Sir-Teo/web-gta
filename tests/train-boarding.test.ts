import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import type {TrainTrack} from '../src/simulation/nativeTrainTracks';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';
import {WorldTrain,trainCarriageModel} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});

// A single published civilian and the actual group 21 entry clips.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const model=readDff(await publishedArchiveEntry('male01.dff'));
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const coach=readIfp(await publishedArchiveEntry('coach.ifp'));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {
  character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco}),
  characterSpeeds:()=>({walk:1,run:3,sprint:5}),
  characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  pedModelStats:()=>({pedType:'CIVMALE'}),
  animations:Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c])),
  scriptAnimation:async(file:string,name:string)=>file==='coach'?coach.animations.find(a=>a.name.toLowerCase()===name):undefined,
  areas:new Map(),stealth:{},decisionMakers:[],acquaintances:new Map(),
 };
}}));

async function platform(clockwise=true,groundY=0){
 const sim=new Simulation(),scene=new Scene(),crowd=new WorldPedestrians(sim,scene,'',()=>undefined);
 sim.placePlayerFeet(35,0,0);
 const asset=await aircraftAssets(570),c=new NativeTrainCarriage(trainCarriageModel(asset));
 c.missionTrain=false;c.stoppedAtStation=c.stopsAtStations=c.passengersCanEnterAndLeave=true;
 c.position=[0,0,-c.model.boxMinZ];c.clockwise=clockwise;
 c.right=[0,clockwise?1:-1,0];c.forward=[clockwise?-1:1,0,0];
 const train=new WorldTrain(sim.world,scene,asset,c,{} as TrainTrack);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(50,1,50).setTranslation(0,groundY-1,0));
 sim.world.step();
 crowd.scanVehicles=()=>[train];
 crowd.trains=()=>[{body:train.body,nativeBody:train.nativeBody,occupied:false,boundRadius:train.boundRadius,train:true,trainVehicle:train}];
 onTestFinished(()=>{crowd.dispose();train.dispose();sim.dispose();});
 await crowd['catalogLoad'];
 const walker=(x:number,z:number)=>new Promise<Pedestrian>((resolve,reject)=>{
  const ok=crowd.spawnParkedDriver('MALE01',{x,y:0,z},0,undefined,undefined,p=>{
   if(!p)return reject(new Error('Walker unavailable'));
   p.loiter=true;resolve(p);
  });
  if(!ok)reject(new Error('No catalog'));
 });
 const tick=()=>{crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();crowd.render(1);};
 return {crowd,train,walker,tick,sim};
}

test.each([true,false])('stopped Streak, clockwise=%s: seek, turn, enter and hand off only after the full coach clip',async clockwise=>{
 const {crowd,train,walker,tick}=await platform(clockwise);
 const p=await walker(clockwise?4:-4,-6),board=vi.fn((_p:Pedestrian)=>true);
 tick();tick(); // Native vehicle scanners run on the 30 Hz control clock.
 expect(p.vehicleScanner?.entities.includes(train)).toBe(true);
 expect(crowd.beginTrainBoarding(train,board)===p).toBe(true);
 await Promise.resolve();
 // As at Unity, both travel directions use the same platform. The mixed
 // point lands inside the scanned 570. Seek ends immediately, behind the
 // actor, then TurnToFace and a 100 ms stand precede the door approach.
 const start={...p.actor.player.position};
 tick();
 const target=p.trainBoarding!.target!;
 expect(Math.hypot(target.x-start.x,target.y-start.y-1,target.z-start.z)).toBeCloseTo(.35);
 expect(target.z).toBeLessThan(start.z);
 const seen=new Set<string>();
 let stand=0;
 for(let i=0;i<600&&p.trainBoarding?.phase!=='getIn';i++){
  if(p.trainBoarding)seen.add(p.trainBoarding.phase);
  if(p.trainBoarding?.phase==='stand')stand++;
  tick();
 }
 expect([...seen]).toEqual(['face','stand','door']);
 expect(stand).toBe(6);
 expect(p.trainBoarding?.phase).toBe('getIn');
 expect(p.trainBoarding?.key).toBe(clockwise?'coach_inr':'coach_inl');
 expect(p.view.inVehiclePose).toBe(true);
 // The 8 s brake hold closes new assignments without killing the live task.
 train.carriage.passengersCanEnterAndLeave=false;
 const duration=clockwise?132:130;
 for(let i=1;i<duration;i++)tick();
 expect(board).not.toHaveBeenCalled();
 expect(crowd.trainBoardingState(train,p)).toBe('approaching');
 tick();tick();
 expect(board).toHaveBeenCalledTimes(1);
 expect(board.mock.calls[0][0]===p).toBe(true);
 expect(crowd.trainBoardingState(train,p)).toBe('gone');
 expect(p.body.isValid()).toBe(false);
});

test.each([true,false])('walk around the high lip of the Unity platform, clockwise=%s',async clockwise=>{
 const {crowd,train,walker,tick,sim}=await platform(clockwise,-.23);
 // Sampled Unity collision, relative to (1721,12.70,1953.71). At the
 // door the platform rises .471 m, beyond the controller's .3 m step.
 const profile=[[1716,13.055],[1718,12.699],[1719,12.556],[1720.5,12.558],
  [1721,12.646],[1723,13.002],[1723.75,13.117],[1725,13.117]];
 const vertices:number[]=[],indices:number[]=[];
 for(const [x,y] of profile){
  const i=vertices.length/3;
  vertices.push(x-1721,y-12.70,-10,x-1721,y-12.70,-3.062);
  if(i)indices.push(i-2,i-1,i,i,i-1,i+1);
 }
 sim.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices)));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(12,.4,1.531).setTranslation(0,.017,-1.531));
 sim.world.step();
 const p=await walker(-3,-4.71),board=vi.fn(()=>true);
 tick();tick();
 expect(crowd.beginTrainBoarding(train,board)===p).toBe(true);
 await Promise.resolve();
 let crossed=false;
 for(let i=0;i<1200&&p.trainBoarding;i++){
  tick();
  const {x,y,z}=p.actor.player.position;
  if(!crossed&&z> -3.062){
   expect(Math.abs(x)).toBeGreaterThan(.9);
   expect(y).toBeGreaterThan(.4);
   crossed=true;
  }
 }
 expect(crossed).toBe(true);
 expect(board).toHaveBeenCalledTimes(1);
});

test('an unscanned coach initially gets a normal seek, then the one-second recheck turns without a stand',async()=>{
 const {crowd,train,walker,tick}=await platform();
 const p=await walker(4,-7);
 crowd.scanVehicles=()=>[];
 crowd.beginTrainBoarding(train,()=>true);
 await Promise.resolve();
 tick();
 expect(p.trainBoarding?.phase).toBe('seek');
 expect(p.trainBoarding?.target?.x).toBeCloseTo(train.coachDoorLocal().x);
 crowd.scanVehicles=()=>[train];
 for(let i=0;i<50;i++)tick();
 expect(p.trainBoarding?.phase).toBe('seek');
 for(let i=0;i<120&&p.trainBoarding?.phase!=='door';i++){
  expect(p.trainBoarding?.phase).not.toBe('stand');
  tick();
 }
 expect(p.trainBoarding?.phase).toBe('door');
});

test('candidate scan uses the platform half-plane, eligible street peds and descending pool slot at equal XY range',async()=>{
 const {crowd,train,walker}=await platform();
 const board=()=>true;
 await walker(0,3); // opposite platform
 await walker(0,-25.01);
 crowd.markTrainAlighter(await walker(0,-3));
 crowd.adoptForScript(await walker(1,-3));
 crowd.giveOrder(await walker(2,-3),{kind:'standStill',seconds:5});
 (await walker(3,-3)).follow=true;
 (await walker(4,-3)).scriptPedType=6;
 const g=await walker(5,-3);
 crowd.scriptGroupFollowers=p=>p===g?0:undefined;
 const high=await walker(-15,-20),low=await walker(15,-20);
 crowd.pedSlotOf=p=>p===high?70:10;
 expect(crowd.beginTrainBoarding(train,board)===high).toBe(true);
 expect(crowd.beginTrainBoarding(train,board)===low).toBe(true);
 expect(crowd.beginTrainBoarding(train,board)).toBeUndefined();
 crowd.cancelTrainBoarding(train,high);
 await Promise.resolve();
 expect(high.trainBoarding).toBeUndefined();
 expect(crowd.beginTrainBoarding(train,board)===high).toBe(true);
});

test.each(['depart','claimed','refused'])('entry interrupted by %s leaves a live walker with no pending seat or stale pose',async reason=>{
 const {crowd,train,walker,tick}=await platform();
 const p=await walker(3,-4),board=vi.fn(()=>false);
 train.occupied=true;
 expect(crowd.beginTrainBoarding(train,board)).toBeUndefined();
 train.occupied=false;
 expect(crowd.beginTrainBoarding(train,board)===p).toBe(true);
 await Promise.resolve();
 for(let i=0;i<480&&p.trainBoarding?.phase!=='getIn';i++)tick();
 expect(p.view.inVehiclePose).toBe(true);
 if(reason==='depart')train.carriage.stoppedAtStation=train.carriage.passengersCanEnterAndLeave=false;
 if(reason==='claimed')crowd.adoptForScript(p);
 for(let i=0;i<150&&p.trainBoarding;i++)tick();
 expect(crowd.trainBoardingState(train,p)).toBe('gone');
 expect(board).toHaveBeenCalledTimes(reason==='refused'?1:0);
 expect(p.body.isValid()).toBe(true);
 expect(p.view.inVehiclePose).toBe(false);
});

test('removing a walker during get-in closes just the selected panel and cancels the handoff',async()=>{
 const {crowd,train,walker,tick}=await platform(true);
 const p=await walker(4,-6),board=vi.fn(()=>true);
 const left=train.root.getObjectByName('door_lf_dummy')!,right=train.root.getObjectByName('door_rf_dummy')!;
 const original=left.matrix.clone();
 tick();tick();
 expect(crowd.beginTrainBoarding(train,board)===p).toBe(true);
 await Promise.resolve();
 for(let i=0;i<600&&p.trainBoarding?.phase!=='getIn';i++)tick();
 expect(p.trainBoarding?.phase).toBe('getIn');
 expect(right.matrix.elements[13]).toBeCloseTo(1.25);
 expect(crowd.removeCollider(p.collider.handle)).toBe(true);
 expect(right.matrix.elements[13]).toBeCloseTo(.25);
 expect(left.matrix.equals(original)).toBe(true);
 expect(p.trainBoarding).toBeUndefined();
 expect(board).not.toHaveBeenCalled();
});
