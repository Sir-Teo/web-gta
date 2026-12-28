import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readVehicleAnimGroups,VEHICLE_ANIM} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import {TrainCabEntry,type CabDriver} from '../src/simulation/nativeTrainCab';
import type {TrainTrack} from '../src/simulation/nativeTrainTracks';
import {trainCarriageModel,WorldTrain} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const cfg=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','latin1'));
const groups=readVehicleAnimGroups(cfg.supplements),clips=new VehicleAnimationLibrary('');
const left={x:-2,y:0,z:0},right={x:2,y:0,z:0},idle={x:0,y:0,cameraYaw:0};

beforeAll(async()=>{
 await RAPIER.init();
 const pack=readIfp(await publishedArchiveEntry('truck.ifp'));
 clips['blocks'].set('truck',new Map(pack.animations.map(a=>[a.name.toLowerCase(),a])));
});

async function locomotive(id:number){
 const model=await aircraftAssets(id),animGroup=groups.get(model.handling.values.animationGroup)!;
 expect(animGroup.id).toBe(2);
 const asset={...model,animGroup},c=new NativeTrainCarriage(trainCarriageModel(asset));
 const world=new RAPIER.World({x:0,y:-20,z:0}),t=new WorldTrain(world,new Scene(),asset,c,{} as TrainTrack);
 onTestFinished(()=>{t.dispose();world.free();});
 const driver={actor:{},canDisplace:()=>true,setOut:vi.fn<CabDriver['setOut']>(),discard:vi.fn()};
 t.engineDriver=driver;
 return {t,c,driver};
}

function arrive(entry:TrainCabEntry){
 const q=entry.doorPoint(),player={position:{...q,y:q.y-1},heading:0,speed:0};
 expect(entry.approach(1/60,player,idle)).toMatchObject({x:0,y:0,walk:false});
 expect(entry.phase).toBe('align');
}

test('the Freight driver remains in the left pull through get-in and the start of closing',async()=>{
 const {t,driver}=await locomotive(537),entry=TrainCabEntry.create(t,left,clips)!;
 expect(entry.side).toBe('left');
 expect(entry.steps.map(s=>[s.key,Math.round(s.clip.duration*60)])).toEqual([
  ['truck_align_lhs',34],['truck_open_lhs',32],['truck_pullout_lhs',54],['truck_getin_lhs',36],['truck_closedoor_lhs',24],
 ]);
 arrive(entry);
 entry.advance(65/60);expect(entry.phase).toBe('open');expect(entry.driverPose()).toBeUndefined();
 entry.advance(1/60);
 expect(entry.playerPose()?.key).toBe('truck_pullout_lhs');
 expect(entry.driverPose()?.key).toBe('truck_jackedlhs');
 expect(entry.occupant).toBe(driver.actor);
 entry.advance(54/60);expect(entry.phase).toBe('getIn');
 entry.advance(49/60);expect(entry.phase).toBe('closeInside');
 expect(driver.setOut).not.toHaveBeenCalled();
 entry.advance(1/60);
 expect(driver.setOut).toHaveBeenCalledExactlyOnceWith({motion:entry.victim,position:expect.objectContaining({x:expect.any(Number)})});
 expect(entry.driverPose()).toBeUndefined();expect(entry.finished).toBe(false);
 entry.advance(10/60);expect(entry.finished).toBe(true);
});

test('the Streak right entry waits for the driver to step out on the left after the shuffle',async()=>{
 const {t,driver}=await locomotive(538),entry=TrainCabEntry.create(t,right,clips)!;
 expect(entry.side).toBe('right');
 expect(entry.steps.map(s=>[s.key,Math.round(s.clip.duration*60)])).toEqual([
  ['truck_align_rhs',34],['truck_open_rhs',32],['truck_getin_rhs',36],['truck_closedoor_rhs',24],['truck_shuffle',24],
 ]);
 arrive(entry);
 entry.advance(125/60);expect(entry.driverPose()).toBeUndefined();
 entry.advance(1/60);expect(entry.phase).toBe('shuffle');expect(entry.driverPose()?.key).toBe('truck_getout_lhs');
 entry.advance(47/60);expect(entry.phase).toBe('seated');expect(entry.finished).toBe(false);
 expect(driver.setOut).not.toHaveBeenCalled();
 entry.advance(1/60);expect(driver.setOut).toHaveBeenCalledExactlyOnceWith();expect(entry.finished).toBe(true);
});

test('a right entry and the displaced driver opening the left panel have distinct sound sources',async()=>{
 const {t}=await locomotive(538),entry=TrainCabEntry.create(t,right,clips)!;
 const events:[string,number][]=[];
 entry.onDoorSound=level=>events.push(['CJ',level]);
 t.engineDriver!.onDoorSound=level=>events.push(['driver',level]);
 arrive(entry);
 for(let frame=0;frame<180;frame++)entry.advance(1/60);
 expect(entry.finished).toBe(true);
 // The 400 ms inside-close clip finishes before the 450 ms close
 // window ends. Its final visual snap has no acting ped.
 expect(events).toEqual([['CJ',60],['driver',60]]);
 entry.cancel();
 expect(events).toHaveLength(2);
});

test('an occupied cab needs every required animation, including the victim clip',async()=>{
 const {t}=await locomotive(537);
 for(const missing of [VEHICLE_ANIM.jackedLHS,VEHICLE_ANIM.openLHS]){
  expect(TrainCabEntry.create(t,left,{slot:(group,id)=>id===missing?undefined:clips.slot(group,id)})).toBeUndefined();
 }
});

test.each([537,538])('empty cab %i still aligns, opens, climbs and closes without a victim',async id=>{
 const {t,driver}=await locomotive(id),rhs=id===538;
 t.engineDriver=undefined;
 const omit=new Set<number>([VEHICLE_ANIM.jackedLHS,VEHICLE_ANIM.pulloutLHS,VEHICLE_ANIM.getoutLHS]);
 const entry=TrainCabEntry.create(t,rhs?right:left,{slot:(group,i)=>omit.has(i)?undefined:clips.slot(group,i)})!;
 arrive(entry);
 entry.advance(66/60);expect(entry.phase).toBe('getIn');
 expect(entry.driverPose()).toBeUndefined();
 entry.advance(36/60);expect(entry.phase).toBe('closeInside');
 entry.advance(24/60);
 if(rhs){expect(entry.phase).toBe('shuffle');entry.advance(24/60);}
 expect(entry.finished).toBe(true);expect(driver.setOut).not.toHaveBeenCalled();
});

test('blocking the nearer right door routes left and excess planar speed cancels through opening',async()=>{
 const {t,c}=await locomotive(538),entry=TrainCabEntry.create(t,right,clips,true)!;
 expect(entry.side).toBe('left');expect(entry.doorPoint().x).toBeLessThan(0);
 const q=entry.doorPoint(),player={position:{...q,x:q.x-3,y:q.y-1},heading:0,speed:0};
 expect(entry.approach(1/60,player,idle)?.x).toBeCloseTo(1);
 expect(entry.phase).toBe('approach');
 c.moveSpeed=[.2,0,.5];expect(entry.valid()).toBe(true);
 c.moveSpeed=[.2,.01,0];expect(entry.valid()).toBe(false);
 c.moveSpeed=[0,0,0];arrive(entry);
 c.moveSpeed=[0,-.21,0];expect(entry.valid()).toBe(false);
 entry.advance(34/60);expect(entry.phase).toBe('open');expect(entry.valid()).toBe(false);
 c.moveSpeed=[0,0,0];entry.advance(32/60);
 c.moveSpeed=[0,-.21,0];expect(entry.phase).toBe('pullout');expect(entry.valid()).toBe(true);
 t.locked=true;expect(entry.valid()).toBe(false);
});

for(const id of [537,538])test.each([
 ['approach',0,[]],['align',15,[]],['open',40,[60,120]],['open',63,[120]],
 ['getIn',76,[120]],['closeInside',123,[120]],['seated',160,[]],
] as const)('engine '+id+' immediate interruption during %s at frame %i',async(phase,frames,expected)=>{
 const {t}=await locomotive(id);
 t.engineDriver=undefined;
 const entry=TrainCabEntry.create(t,left,clips)!;
 if(frames)arrive(entry);
 for(let i=0;i<frames;i++)entry.advance(1/60);
 expect(entry.phase).toBe(phase);
 const levels:number[]=[];
 entry.onDoorSound=level=>levels.push(level);
 entry.cancel(true);
 expect(levels).toEqual(expected);
 // The final close restored the logical angle as well as the panel.
 t.setCabDoor('left',0,entry.onDoorSound);
 expect(levels).toEqual(expected);
});

test('ordinary invalidation of an open locomotive door resets the panel silently',async()=>{
 const {t}=await locomotive(537),entry=TrainCabEntry.create(t,left,clips)!;
 arrive(entry);entry.advance(63/60);
 const sound=vi.fn();
 entry.onDoorSound=sound;
 entry.cancel();
 t.setCabDoor('left',0,sound);
 expect(sound).not.toHaveBeenCalled();
});
