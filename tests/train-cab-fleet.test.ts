import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readCarColors} from '../src/assets/carColors';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readVehicleAnimGroups} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {TRAIN_TRACK_FILES,readTrainTrack} from '../src/simulation/nativeTrainTracks';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const files='public/play/world/files/';
const tracks=TRAIN_TRACK_FILES.map(file=>readTrainTrack(readFileSync(files+'data/paths/'+file,'utf8')));
const colors=readCarColors(readFileSync(files+'vehicles/carcols.dat','utf8'));
const groups=readVehicleAnimGroups(readHandling(readFileSync(files+'vehicles/handling.cfg','latin1')).supplements);
const clips=new VehicleAnimationLibrary('');
beforeAll(async()=>{
 await RAPIER.init();
 const pack=readIfp(await publishedArchiveEntry('truck.ifp'));
 clips['blocks'].set('truck',new Map(pack.animations.map(a=>[a.name.toLowerCase(),a])));
});

async function align(right=false){
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'train-cab-test:');
 onTestFinished(()=>{fleet.dispose();sim.dispose();});
 const load=async(id:number)=>{
  const model=await aircraftAssets(id);
  return {...model,animGroup:groups.get(model.handling.values.animationGroup)};
 };
 Object.assign(fleet,{catalogReady:Promise.resolve({load,colors,colourRotation:{choose:()=>0}}),loadedTracks:tracks,tracks:Promise.resolve(tracks)});
 fleet.trainClips={load:async()=>{},slot:clips.slot.bind(clips)};
 const driver={actor:{},canDisplace:()=>true,setOut:vi.fn(),discard:vi.fn()};
 fleet.createTrainDriver=t=>{
  driver.setOut.mockImplementation(()=>{t.engineDriver=undefined;});
  return driver;
 };
 const train=(await fleet.spawnMissionTrain(right?11:10,{x:1725.55,y:-1953.278,z:12.5},true,60000))!;
 const c=train.carriage,[x,y,z]=c.position,side=right?2:-2;
 sim.placePlayerFeet(x+c.right[0]*side,z+c.model.boxMinZ,-y-c.right[1]*side);
 expect(fleet.beginTrainEntry(train)).toBe(true);
 const entry=train.cabEntry!,q=entry.doorPoint();
 sim.placePlayerFeet(q.x,q.y-1,q.z);
 const tick=(frames=1,cancel=false)=>fleet.stepTrainEntry(frames/60,{x:0,y:0,cameraYaw:0},cancel);
 tick();
 expect(entry.phase).toBe('align');
 expect(sim.playerCollider.isEnabled()).toBe(false);
 expect(sim.cameraExcludedBody).toBe(train.body);
 function released(){
  expect(train.cabEntry).toBeUndefined();
  expect(fleet.entryTrain).toBeUndefined();
  tick(200); // The cancelled entry must not seat CJ later.
  expect(fleet.occupiedTrain).toBeUndefined();
  expect(train.occupied).toBe(false);
  expect(sim.playerCollider.isEnabled()).toBe(true);
  expect(sim.cameraExcludedBody).toBeUndefined();
 }
 return {fleet,train,entry,driver,tick,released};
}

test.each(['abort','freeze','excess speed'])('Cab entry cancelled by %s during opening frees CJ without removing the driver',async reason=>{
 const {train,entry,driver,tick,released}=await align();
 tick(44);
 expect(entry.phase).toBe('open');
 if(reason==='freeze')train.frozen=true;
 if(reason==='excess speed')train.carriage.moveSpeed=[.2,.01,0];
 tick(1,reason==='abort');
 released();
 expect(train.engineDriver).toBe(driver);
 expect(driver.setOut).not.toHaveBeenCalled();
 expect(driver.discard).not.toHaveBeenCalled();
});

test('the speed gate ends once the paired pullout begins',async()=>{
 const {fleet,train,entry,driver,tick}=await align();
 train.carriage.moveSpeed=[.2,0,.5];
 tick(67);
 expect(entry.phase).toBe('pullout');
 train.carriage.moveSpeed=[.2,.01,0];
 tick(104);
 expect(driver.setOut).toHaveBeenCalledTimes(1);
 expect(fleet.occupiedTrain).toBeUndefined();
 tick(10);
 expect(fleet.occupiedTrain).toBe(train);
 expect(fleet.entryTrain).toBeUndefined();
 expect(driver.setOut).toHaveBeenCalledTimes(1);
});

test('a different driver taking the cab during alignment cancels the old pairing',async()=>{
 const {train,driver,tick,released}=await align();
 const replacement={actor:{},canDisplace:()=>true,setOut:vi.fn(),discard:vi.fn()};
 train.engineDriver=replacement;
 tick();
 released();
 expect(train.engineDriver).toBe(replacement);
 expect(replacement.setOut).not.toHaveBeenCalled();
 expect(driver.setOut).not.toHaveBeenCalled();
});

test('removal during a Freight pullout drops the driver once without setting him out of a deleted train',async()=>{
 const {fleet,train,entry,driver,tick,released}=await align();
 tick(67);
 expect(entry.phase).toBe('pullout');
 expect(entry.occupant).toBe(driver.actor);
 fleet.removeMissionTrain(train);
 released();
 expect(train.body.isValid()).toBe(false);
 expect(driver.discard).toHaveBeenCalledTimes(1);
 expect(driver.setOut).not.toHaveBeenCalled();
});

test('leaving a Streak just after the shuffle sets the outgoing driver on foot once',async()=>{
 const {fleet,train,entry,driver,tick,released}=await align(true);
 tick(151);
 expect(entry.phase).toBe('seated');
 expect(fleet.occupiedTrain).toBe(train);
 expect(entry.driverPose()?.key).toBe('truck_getout_lhs');
 expect(driver.setOut).not.toHaveBeenCalled();
 fleet.leaveTrain();
 released();
 expect(train.engineDriver).toBeUndefined();
 expect(driver.setOut).toHaveBeenCalledExactlyOnceWith();
 expect(driver.discard).not.toHaveBeenCalled();
});
