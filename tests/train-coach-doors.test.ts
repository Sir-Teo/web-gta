import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readVehicleAnimGroups,VEHICLE_ANIM as slot} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import {TrainCabEntry,TrainCabExit} from '../src/simulation/nativeTrainCab';
import type {TrainTrack} from '../src/simulation/nativeTrainTracks';
import {trainCarriageModel,WorldTrain} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const files='public/play/world/files/';
const groups=readVehicleAnimGroups(readHandling(readFileSync(files+'vehicles/handling.cfg','latin1')).supplements);
const clips=new VehicleAnimationLibrary('');
beforeAll(async()=>{
 await RAPIER.init();
 for(const name of ['coach','truck','ped']){
  const bytes=name==='ped'?new Uint8Array(readFileSync(files+'animations/ped.ifp')):await publishedArchiveEntry(name+'.ifp');
  clips['blocks'].set(name,new Map(readIfp(bytes).animations.map(a=>[a.name.toLowerCase(),a])));
 }
});
async function carriage(id=570){
 const model=await aircraftAssets(id);
 const asset={...model,animGroup:groups.get(model.handling.values.animationGroup)!},c=new NativeTrainCarriage(trainCarriageModel(asset));
 const world=new RAPIER.World({x:0,y:-20,z:0}),t=new WorldTrain(world,new Scene(),asset,c,{} as TrainTrack);
 onTestFinished(()=>{t.dispose();world.free();});
 return t;
}
test.each(['left','right'] as const)('570 %s door translates along native Y at the original hinge',async side=>{
 const t=await carriage();
 const panel=t.root.getObjectByName(side==='left'?'door_lf_dummy':'door_rf_dummy')!;
 const opposite=t.root.getObjectByName(side==='left'?'door_rf_dummy':'door_lf_dummy')!;
 const other=opposite.matrix.clone(),closed=panel.matrix.clone();
 for(const ratio of [1,.5,.8,.12,0]){
  t.setCoachDoor(side,ratio);
  const expected=closed.clone();expected.elements[13]=.25+ratio;
  expect(panel.matrix.elements).toEqual(expected.elements);
  expect(opposite.matrix.equals(other)).toBe(true);
  expect(panel.matrixWorldNeedsUpdate).toBe(true);
  t.root.updateMatrixWorld();
 }
});

test.each([true,false])('570 entry uses the near side regardless of the route direction, right = %s',async right=>{
 const t=await carriage();t.carriage.clockwise=!right;
 const entry=TrainCabEntry.create(t,{x:right?2:-2,y:0,z:0},clips)!;
 const sounds:number[]=[];entry.onDoorSound=level=>sounds.push(level);
 expect(entry?.side).toBe(right?'right':'left');
 expect(entry.steps.map(s=>[s.key,Math.round(60*s.clip.duration)])).toEqual(right?
  [['car_align_rhs',8],['coach_inr',132],['car_shuffle_rhs',24]]:[['car_align_lhs',8],['coach_inl',130]]);
 const q=entry.doorPoint();
 const panel=t.root.getObjectByName(right?'door_rf_dummy':'door_lf_dummy')!;
 entry.approach(1/60,{position:{...q,y:q.y-1+.79},heading:0,speed:0},{x:0,y:0,cameraYaw:0});
 expect(entry.phase).toBe('align');
 entry.advance(8/60);
 expect(sounds).toEqual([]);
 expect(entry.phase).toBe('getIn');
 const pose=entry.playerPose()!,root=pose.clip.tracks.find(t=>t.boneId===0)!.translations!;
 expect(pose.local.z+root[2]).toBeCloseTo(q.y+.79-t.carriage.position[2],5);
 expect(panel.matrix.elements[13]).toBeCloseTo(1.25,5);
 entry.advance(1);
 expect(entry.playerPose()?.key).toBe(right?'coach_inr':'coach_inl');
 expect(panel.matrix.elements[13]).toBeCloseTo(1.25,5);
 entry.advance((right?72:70)/60);
 expect(panel.matrix.elements[13]).toBeCloseTo(.25,5);
 if(right){expect(entry.phase).toBe('shuffle');entry.advance(.4);}
 expect(entry.finished).toBe(true);
 expect(sounds).toEqual([120]);
});

test('570 uses the original animation groups for entry, exit and the outside close',async()=>{
 const group=groups.get(21)!;
 expect(group.special).toBe(66);
 const names=[slot.alignLHS,slot.alignRHS,slot.getinLHS,slot.getinRHS,slot.shuffle,slot.getoutLHS,slot.getoutRHS,slot.closeLHS,slot.closeRHS];
 expect(names.map(id=>{const s=clips.slot(group,id)!;return [s.key,Math.round(60*s.clip.duration)];})).toEqual([
  ['car_align_lhs',8],['car_align_rhs',8],['coach_inl',130],['coach_inr',132],['car_shuffle_rhs',24],
  ['coach_outl',104],['coach_outr',110],['car_close_lhs',44],['car_close_rhs',44],
 ]);
});

test.each([true,false])('a 570 passenger opens and closes only the selected door, right = %s',async right=>{
 const t=await carriage(),side=right?'right':'left';
 const exit=TrainCabExit.create(t,clips,side)!;
 const sounds:number[]=[];exit.onDoorSound=level=>sounds.push(level);
 const frame=t.root.getObjectByName(right?'door_rf_dummy':'door_lf_dummy')!;
 const other=t.root.getObjectByName(right?'door_lf_dummy':'door_rf_dummy')!;
 const untouched=other.matrix.clone();
 const length=(right?110:104)/60;
 expect(exit.pose().key).toBe(right?'coach_outr':'coach_outl');
 expect(exit.advance(.05)).toBe(false);
 expect(frame.matrix.elements[13]).toBeCloseTo(.25,6);
 exit.advance(.195);
 expect(frame.matrix.elements[13]).toBeCloseTo(.75,6);
 exit.advance(.2);
 expect(frame.matrix.elements[13]).toBeCloseTo(1.25,6);
 expect(exit.advance(length-.445)).toBe(false);
 expect(exit.phase).toBe('closeOutside');
 expect(exit.pose().key).toBe(right?'car_close_rhs':'car_close_lhs');
 expect(exit.advance(.165)).toBe(false);
 expect(frame.matrix.elements[13]).toBeCloseTo(.75,6);
 expect(exit.advance(.1)).toBe(false);
 expect(frame.matrix.elements[13]).toBeCloseTo(.25,6);
 expect(exit.advance(44/60-.265)).toBe(true);
 // The first 50 ms sample and both zero requests after the close
 // window are actor driven. The animation-end snaps stay silent.
 expect(sounds).toEqual([120,120,120]);
 exit.cancel();expect(sounds).toHaveLength(3);
 expect(untouched.equals(other.matrix)).toBe(true);
});

test('a 570 exit samples input exactly when outside close would start',async()=>{
 const t=await carriage(),exit=TrainCabExit.create(t,clips)!;
 expect(exit.advance(1,true)).toBe(false);
 expect(exit.advance(.8,false)).toBe(false);
 expect(exit.phase).toBe('closeOutside');
 expect(exit.advance(.1,true)).toBe(false);
 expect(exit.advance(.6)).toBe(true);
 const suppressed=TrainCabExit.create(t,clips)!;
 expect(suppressed.advance(104/60,true)).toBe(true);
 expect(t.root.getObjectByName('door_lf_dummy')!.matrix.elements[13]).toBeCloseTo(1.25);
});
