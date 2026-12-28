import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCarColors} from '../src/assets/carColors';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {TRAIN_TRACK_FILES,readTrainTrack} from '../src/simulation/nativeTrainTracks';
import {VEHICLE_SLOT_CAPACITY} from '../src/simulation/nativeVehicleSlots';
import {aircraftAssets as vehicleAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const tracks=TRAIN_TRACK_FILES.map(file=>readTrainTrack(readFileSync('public/play/world/files/data/paths/'+file,'utf8')));
const colors=readCarColors(readFileSync('public/play/world/files/vehicles/carcols.dat','utf8'));
function fixture(load=vehicleAssets,held:number[]=[]){
 const sim=new Simulation(),scene=new Scene(),fleet=new WorldFleet(sim,scene,{} as never,undefined,'saved-train-test:',held);
 onTestFinished(()=>{fleet.dispose();sim.dispose();});
 // Use the public DFF, embedded COL, CARCOLS, handling and rails without HTTP.
 Object.assign(fleet,{catalogReady:Promise.resolve({load,colors,colourRotation:{choose:()=>0}}),loadedTracks:tracks,tracks:Promise.resolve(tracks)});
 return {fleet,sim,scene,slots:fleet['slots']};
}

const station={x:1725.55,y:-1953.278,z:12.5};
const placement={...station,vehicleSlot:41,train:{trackId:0,railDistance:5636.584,clockwise:true,missionTrain:true,stopsAtStations:false,forceSlowDown:true}};

for(const id of [537,538])test('saved '+id+' projects one stopped, driveable engine in its pool slot',async()=>{
 const {fleet,sim,scene,slots}=fixture();
 const clockwise=id===537,original=(await fleet.spawnMissionTrain(clockwise?10:11,station,clockwise,60000))!;
 expect(original.carriage.next).toBeDefined();
 expect(original.colourIndices).toEqual([1,1,0,0]);
 const {trackId,railDistance,forward,position:[x,y,z]}=original.carriage;
 fleet.removeMissionTrain(original);
 expect(slots.count).toBe(0);
 const flags={trackId,railDistance,clockwise,missionTrain:clockwise,stopsAtStations:!clockwise,forceSlowDown:false};
 const colours=[4,3,2,1];
 const engine=(await fleet.spawnSavedTrain(id,{x,y,z,vehicleSlot:41,train:{...flags,colours}},()=>true))!;
 colours[0]=12;
 expect(engine.colourIndices).toEqual([4,3,2,1]);
 expect(fleet.vehicleSlot(engine)).toBe(41);
 expect(slots.count).toBe(1);
 expect([...fleet.trains]).toEqual([engine]);
 expect(fleet.trainFor(engine.carriage)).toBe(engine);
 expect(engine.carriage).toMatchObject({...flags,isFront:true,isLast:true,position:[x,y,z],forward,
  cruiseSpeed:0,moveSpeed:[0,0,0],turnSpeed:0,stoppedAtStation:false});
 expect(Math.abs(engine.carriage.speed)).toBe(0);
 expect(engine.carriage.next).toBeUndefined();
 expect(engine.carriage.prev).toBeUndefined();
 expect(engine.body.translation()).toMatchObject({x:Math.fround(x),y:Math.fround(z),z:Math.fround(-y)});
 expect(engine.root.position).toMatchObject(engine.body.translation());
 const velocity=engine.body.linvel();
 expect(Math.hypot(velocity.x,velocity.y,velocity.z)).toBe(0);
 expect(fleet.boardTrain(engine)).toBe(true);
 expect(sim.playerCollider.isEnabled()).toBe(false);
 fleet.stepTrains(1,1,0,{accelerate:0,brake:0});sim.world.step();
 expect(engine.body.translation()).toMatchObject({x:Math.fround(x),y:Math.fround(z),z:Math.fround(-y)});
 expect(engine.carriage.moveSpeed).toEqual([0,0,0]);
 expect(engine.carriage.railDistance).toBe(railDistance);
 fleet.stepTrains(1,21,0,{accelerate:255,brake:0});
 expect((engine.carriage.railDistance-railDistance)*(clockwise?1:-1)).toBeGreaterThan(0);
 fleet.removeTrainCarriage(engine);
 expect(fleet.trainFor(engine.carriage)).toBeUndefined();
 expect(engine.body.isValid()).toBe(false);
 expect(scene.children).toHaveLength(0);
 expect(slots.count).toBe(0);
});

test('traffic cannot claim a saved engine slot during startup or while its track is streaming',async()=>{
 const {fleet,slots}=fixture(vehicleAssets,[0,4]);
 const ambient=Array.from({length:5},()=>({} as Parameters<typeof slots.allocate>[0]));
 expect(ambient.map(v=>slots.allocate(v))).toEqual([1,2,3,5,6]);
 const pending=fleet.spawnSavedTrain(537,{...placement,vehicleSlot:4},()=>true);
 fleet.releaseLoadHolds();
 expect(slots.reserve(4)).toBeUndefined();
 const unclaimed=slots.reserve(0)!;
 expect(unclaimed).toBeDefined();
 unclaimed.cancel();
 const engine=(await pending)!;
 expect(fleet.vehicleSlot(engine)).toBe(4);
 for(const car of ambient)slots.release(car);
 expect(slots.count).toBe(1);
});

test('a late train download after cancellation releases its reservation without publishing a body',async()=>{
 const {fleet,sim,scene,slots}=fixture();
 const before=sim.world.bodies.len();
 let allowed=true;
 const pending=fleet.spawnSavedTrain(537,placement,()=>allowed);
 expect(slots.reserve(41)).toBeUndefined();
 allowed=false;
 expect(await pending).toBeUndefined();
 expect(slots.count).toBe(0);
 expect(fleet.trains.size).toBe(0);
 expect(scene.children).toHaveLength(0);
 expect(sim.world.bodies.len()).toBe(before);
});

test('a slot conflict cannot steal another reservation, and disposing the fleet drops engine references',async()=>{
 const {fleet,slots}=fixture();
 const occupied=slots.reserve(41)!;
 const engine=(await fleet.spawnSavedTrain(537,placement,()=>true))!;
 expect(slots.count).toBe(2);
 expect(fleet.vehicleSlot(engine)).not.toBe(41);
 expect(fleet.boardTrain(engine)).toBe(true);
 fleet.dispose();
 expect(fleet.occupiedTrain).toBeUndefined();
 expect(fleet.trainFor(engine.carriage)).toBeUndefined();
 expect(engine.body.isValid()).toBe(false);
 expect(slots.count).toBe(1);
 occupied.cancel();
});

test('teardown during streaming releases the incoming slot without adding a train',async()=>{
 const {fleet,slots,scene}=fixture();
 const pending=fleet.spawnSavedTrain(537,placement,()=>true);
 expect(slots.count).toBe(1);
 fleet.dispose();
 expect(await pending).toBeUndefined();
 expect(slots.count).toBe(0);
 expect(fleet.trains.size).toBe(0);
 expect(scene.children).toHaveLength(0);
});

test('a rejected model download frees the slot, and its retry can fill the last available slot',async()=>{
 let failed=false;
 const {fleet,slots}=fixture(async id=>{
  if(!failed){failed=true;throw new Error('missing model');}
  return vehicleAssets(id);
 });
 for(let i=0;i<VEHICLE_SLOT_CAPACITY;i++)if(i!==41)slots.reserve(i);
 await expect(fleet.spawnSavedTrain(537,placement,()=>true)).rejects.toThrow('missing model');
 expect(slots.hasSpace()).toBe(true);
 const engine=await fleet.spawnSavedTrain(537,placement,()=>true);
 expect(engine&&fleet.vehicleSlot(engine)).toBe(41);
 expect(await fleet.spawnSavedTrain(537,placement,()=>true)).toBeUndefined();
 expect(fleet.trains.size).toBe(1);
});

test('invalid engine, wrong track, unbounded distance or incompatible saved pose cannot publish',async()=>{
 const {fleet,slots,scene}=fixture();
 expect(await fleet.spawnSavedTrain(570,placement,()=>true)).toBeUndefined();
 for(const changes of [{trackId:tracks.length},{railDistance:NaN},{railDistance:-1},{railDistance:tracks[0].totalLength},{railDistance:100}]){
  expect(await fleet.spawnSavedTrain(537,{...placement,train:{...placement.train,...changes}},()=>true)).toBeUndefined();
 }
 expect(slots.count).toBe(0);
 expect(scene.children).toHaveLength(0);
});

test.each([true,false])('the Streak coach can be boarded from the platform and follows its engine, clockwise %s',async clockwise=>{
 const {fleet,sim}=fixture();
 const engine=(await fleet.spawnMissionTrain(11,station,clockwise,60000))!;
 const coach=fleet.trainFor(engine.carriage.next)!;
 const c=coach.carriage,[x,y,z]=c.position,side=(clockwise?1:-1)*(coach.nativeBody.boundsMax.x+1);
 sim.placePlayerFeet(x+c.right[0]*side,z-1.85,-y-c.right[1]*side);
 c.stoppedAtStation=c.passengersCanEnterAndLeave=true;
 expect(fleet.trainForEntry()?.modelId).toBe(570);
 expect(fleet.trainForEntry(engine)).toBeUndefined();
 // An ambient rider can give CJ the seat until a mission claims it.
 fleet.trainDriverPending=t=>t===coach;
 expect(fleet.trainForEntry(coach)).toBeUndefined();
 expect(fleet.boardTrain(coach)).toBe(false);
 expect(sim.playerCollider.isEnabled()).toBe(true);
 fleet.trainDriverPending=undefined;
 coach.locked=true;
 expect(fleet.trainForEntry()).toBeUndefined();
 coach.locked=false;
 coach.frozen=true;
 expect(fleet.trainForEntry()).toBeUndefined();
 coach.frozen=false;
 coach.recordingSlot=0;
 expect(fleet.trainForEntry()).toBeUndefined();
 coach.recordingSlot=-1;
 c.trackId=1;
 expect(fleet.trainForEntry()).toBeUndefined();
 c.trackId=0;
 const start={...sim.player.position};
 sim.player.position.y=z+c.model.boxMinZ+2.01;
 expect(fleet.trainForEntry()).toBeUndefined();
 sim.player.position={...start,x:start.x+10*c.forward[0],z:start.z-10*c.forward[1]};
 expect(fleet.trainForEntry()).toBeUndefined();
 sim.player.position=start;
 c.moveSpeed=[.12,.161,0];
 expect(fleet.trainForEntry()).toBeUndefined();
 c.moveSpeed=[-.2,0,.1];
 expect(fleet.trainForEntry()?.modelId).toBe(570);
 c.moveSpeed=[0,0,0];
 expect(fleet.boardTrain()).toBe(true);
 expect(fleet.occupiedTrain===coach).toBe(true);
 expect(sim.playerCollider.isEnabled()).toBe(false);
 expect(fleet.trainForEntry()).toBeUndefined();
 engine.carriage.cruiseSpeed=35;
 const before=c.railDistance;
 for(let i=0;i<30;i++){
  fleet.stepTrains(1,60_000+i*20,3,{accelerate:0,brake:255});
  sim.world.step();
  fleet.syncTrainDriver();
 }
 expect(Math.abs(c.railDistance-before)).toBeGreaterThan(.05);
 expect(c.speed).toBe(engine.carriage.speed);
 expect(engine.carriage.padBrake).toBe(0);
 expect(sim.player.position.x).toBeCloseTo(c.position[0],3);
 expect(sim.player.position.z).toBeCloseTo(-c.position[1],3);
 fleet.removeAllTrains();
 expect(fleet.trains.size).toBe(3);
 fleet.removeMissionTrain(engine);
 expect(fleet.occupiedTrain).toBeUndefined();
 expect(sim.playerCollider.isEnabled()).toBe(true);
});

test('a Freight flatbed does not offer the Streak ride',async()=>{
 const {fleet,sim}=fixture();
 const engine=(await fleet.spawnMissionTrain(10,station,true,60000))!;
 const flat=fleet.trainFor(engine.carriage.next)!;
 const c=flat.carriage,[x,y,z]=c.position;
 c.stoppedAtStation=c.passengersCanEnterAndLeave=true;
 sim.placePlayerFeet(x+c.right[0]*2,z-1.5,-y-c.right[1]*2);
 expect(fleet.trainForEntry()).toBeUndefined();
 expect(fleet.boardTrain(flat)).toBe(false);
});

// Creation dispatch is independent of the route direction and train owner.
// Profile 12 ends with a second 537; the driver belongs only to the head.
test('the 16 shipped train layouts create one driver on a locomotive head and none on trams',async()=>{
 const {fleet}=fixture();
 let added=0,removed=0,out=0;
 fleet.createTrainDriver=train=>{
  expect(train.carriage.isFront).toBe(true);
  expect([...fleet.trains].at(-1)?.carriage.isLast).toBe(true);
  added++;
  return {actor:{},canDisplace:()=>true,setOut:()=>{out++;},discard:()=>{removed++;}};
 };
 for(let profile=0;profile<16;profile++){
  const count=added,tram=[8,9,14].includes(profile);
  const head=(await fleet.spawnMissionTrain(profile,station,!!(profile&1),60000))!;
  expect(added-count).toBe(tram?0:1);
  for(const t of fleet.trains)expect(!!t.engineDriver).toBe(t===head&&!tram);
  fleet.releaseMissionTrain(head);
  fleet.stepTrains(1,60050,3);
  expect(added-count).toBe(tram?0:1);
  fleet.removeMissionTrain(head);
  expect(removed).toBe(added);
  expect(out).toBe(0);
  expect(head.engineDriver).toBeUndefined();
  head.dispose();expect(removed).toBe(added);
 }
 expect(added).toBe(13);
});

test.each([true,false])('a protected locomotive driver yields only to a script warp or after release, warp = %s',async warp=>{
 const {fleet,sim}=fixture();
 let locked=true,added=0,removed=0,out=0;
 fleet.createTrainDriver=train=>{
  added++;
  return {actor:{},canDisplace:()=>!locked,setOut(){expect(train.occupied).toBe(false);out++;train.engineDriver=undefined;},discard(){removed++;}};
 };
 const head=(await fleet.spawnMissionTrain(10,station,false,60000))!;
 const c=head.carriage,[x,y,z]=c.position,side=head.nativeBody.boundsMin.x-1;
 sim.placePlayerFeet(x+c.right[0]*side,z+c.model.boxMinZ,-y-c.right[1]*side);
 expect(fleet.trainForEntry()).toBeUndefined();
 expect(fleet.boardTrain(head)).toBe(false);
 expect(out).toBe(0);
 if(!warp){
  locked=false;
  expect(fleet.trainForEntry()===head).toBe(true);
 }
 expect(fleet.boardTrain(head,warp)).toBe(true);
 expect(out).toBe(1);
 expect(head.engineDriver).toBeUndefined();
 fleet.leaveTrain();
 fleet.stepTrains(1,61000,3);
 expect(head.engineDriver).toBeUndefined();
 expect(fleet.boardTrain(head)).toBe(true);
 fleet.removeMissionTrain(head);
 expect({added,out,removed}).toEqual({added:1,out:1,removed:0});
});

test('restoring a player singleton bypasses the engine driver factory',async()=>{
 const {fleet}=fixture();
 let calls=0;
 fleet.createTrainDriver=()=>{calls++;return undefined;};
 const train=await fleet.spawnSavedTrain(537,placement,()=>true);
 expect(train?.modelId).toBe(537);
 expect(calls).toBe(0);
});
