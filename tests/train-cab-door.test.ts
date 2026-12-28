import RAPIER from '@dimforge/rapier3d-compat';
import {Scene,Vector3} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import type {TrainTrack} from '../src/simulation/nativeTrainTracks';
import {WorldTrain,trainCarriageModel} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

async function carriage(id:number){
 const asset=await aircraftAssets(id),c=new NativeTrainCarriage(trainCarriageModel(asset));
 const world=new RAPIER.World({x:0,y:-20,z:0}),train=new WorldTrain(world,new Scene(),asset,c,{} as TrainTrack);
 onTestFinished(()=>{train.dispose();world.free();});
 return train;
}

test.each([
 [537,-1.54,5.533665,1.54,5.533665,.538531],
 [538,-1.478732,6.534421,1.478856,6.534453,.251957],
])('locomotive %i swings its cab doors independently around their original hinges',async(id,lx,ly,rx,ry,height)=>{
 const train=await carriage(id);
 for(const side of ['left','right'] as const){
  const lf=side==='left',name=lf?'door_lf':'door_rf';
  const door=train.root.getObjectByName(name+'_dummy')!;
  expect(door.getObjectByName(name+'_ok')).toBeDefined();
  const opposite=train.root.getObjectByName(lf?'door_rf_dummy':'door_lf_dummy')!;
  const initial=door.matrix.clone(),other=opposite.matrix.clone();
  const pivot=new Vector3().setFromMatrixPosition(initial);
  expect(pivot.distanceTo(new Vector3(lf?lx:rx,lf?ly:ry,height))).toBeLessThan(.000001);
  for(const ratio of [.5,1,1.5,.25,0]){
   train.setCabDoor(side,ratio);
   expect(door.matrixWorldNeedsUpdate).toBe(true);
   train.root.updateMatrixWorld();
   expect(new Vector3().setFromMatrixPosition(door.matrix).equals(pivot)).toBe(true);
   const m=door.matrix.elements;
   expect(Math.atan2(m[1],m[0])).toBeCloseTo((lf?-1:1)*Math.min(1,ratio)*72*Math.PI/180,6);
   expect(opposite.matrix.equals(other)).toBe(true);
  }
  expect(door.matrix.equals(initial)).toBe(true);
 }
});

test('the locomotive door command leaves the sliding coach door alone',async()=>{
 const train=await carriage(570),frame=train.root.getObjectByName('door_lf_dummy')!;
 const closed=frame.matrix.clone();
 train.setCabDoor('left',1);
 expect(frame.matrix.equals(closed)).toBe(true);
});
