import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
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
 const heard:number[]=[],emit=(level:60|120)=>heard.push(level);
 return {train,heard,emit};
}

test.each([537,538])('cab %i reports each side leaving closed and returning to zero, including after silent animation',async id=>{
 const {train,heard,emit}=await carriage(id);
 train.setCoachDoor('left',1,emit);
 train.setCabDoor('left',0,emit);
 expect(heard).toEqual([]);
 train.setCabDoor('left',.1,emit);
 train.setCabDoor('left',1,emit);
 train.setCabDoor('right',1,emit);
 train.setCabDoor('right',.5,emit);
 expect(heard).toEqual([60,60]);
 train.setCabDoor('left',0,emit);
 train.setCabDoor('left',0,emit);
 train.setCabDoor('right',0);
 train.setCabDoor('right',0,emit);
 expect(heard).toEqual([60,60,120]);
 train.setCabDoor('left',1);
 train.setCabDoor('left',0,emit);
 expect(heard).toEqual([60,60,120,120]);
});

test('570 uses the CDoor angle for sound and a separate translation for the sliding panel',async()=>{
 const {train,heard,emit}=await carriage(570),panel=train.root.getObjectByName('door_rf_dummy')!;
 train.setCabDoor('right',1,emit);
 train.setCoachDoor('right',1,emit);
 expect(panel.matrix.elements[13]).toBe(1.25);
 expect(heard).toEqual([]);
 train.setCoachDoor('right',0,emit);
 train.setCoachDoor('right',0,emit);
 expect(panel.matrix.elements[13]).toBe(.25);
 expect(heard).toEqual([120,120]);
 // The native closed test compares 1.25 * ratio with .25 in float32.
 train.setCoachDoor('right',.2);
 expect(panel.matrix.elements[13]).toBeCloseTo(.45,6);
 train.setCoachDoor('left',1,emit);
 train.setCoachDoor('right',.2,emit);
 expect(heard).toEqual([120,120]);
 train.setCoachDoor('right',.20000002,emit);
 train.setCoachDoor('right',0,emit);
 expect(heard).toEqual([120,120,60,120]);
 train.setCoachDoor('right',.2);
 train.setCoachDoor('right',0,emit);
 expect(heard).toEqual([120,120,60,120,60]);
});

test.each([537,570])('missing frame on %i suppresses sound and leaves the logical door unchanged',async id=>{
 const {train,heard,emit}=await carriage(id);
 const door=train.root.getObjectByName('door_lf_dummy')!,parent=door.parent!;
 const set=(ratio:number)=>train.passengerCoach?train.setCoachDoor('left',ratio,emit):train.setCabDoor('left',ratio,emit);
 parent.remove(door);
 set(id===570?0:1);
 set(.2);
 expect(heard).toEqual([]);
 parent.add(door);
 set(1);
 expect(heard).toEqual(id===570?[]:[60]);
});

test('a carriage without its visual cannot post a door sound',()=>{
 const heard:number[]=[],emit=(level:60|120)=>heard.push(level);
 for(const modelId of [537,570]){
  const train=Object.assign(Object.create(WorldTrain.prototype) as WorldTrain,{modelId});
  train.setCabDoor('left',1,emit);
  train.setCoachDoor('right',0,emit);
 }
 expect(heard).toEqual([]);
});
