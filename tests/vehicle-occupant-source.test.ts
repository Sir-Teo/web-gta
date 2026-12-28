import {readFileSync} from 'node:fs';
import {Object3D,Scene} from 'three';
import {expect,test,vi} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readIfp} from '../src/assets/ifp';
import {VehicleOccupants} from '../src/render/VehicleOccupants';

const clip=readIfp(readFileSync('tests/fixtures/animation-rig.ifp')).animations[0];
const source={model:readDff(readFileSync('tests/fixtures/dragonff-skin.dff')),textures:[],clip,track:0};
const character=vi.fn(async()=>source);
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>({
 animations:{car_sit:clip},models:[source],character,
 loadedCharacter:(name:string)=>name.toLowerCase()==='smoke'?{source}:undefined,
})}));

test('a named walker renders on the first seated frame, while cold occupants still stream',async()=>{
 const scene=new Scene(),occupants=new VehicleOccupants(scene,'');
 await Promise.resolve();
 const car={car:{root:new Object3D(),body:{handle:1}},contactBrightness:()=>1};
 const pose={key:'script:1:driver',driver:true,car,local:{x:2,y:3,z:4},clip:'bmx_ride',animation:clip,seconds:0};
 try{
  occupants.update([{...pose,model:'SMOKE'}]);
  expect(occupants.positionOf(pose.key)?.toArray()).toEqual([2,4,-3]);
  expect(scene.children[0].visible).toBe(true);
  expect(character).not.toHaveBeenCalled();
  occupants.update([{...pose,model:'other'}]);
  expect(occupants.positionOf(pose.key)).toBeUndefined();
  expect(character).toHaveBeenCalledWith('other');
  await Promise.resolve();
  occupants.update([{...pose,model:'other'}]);
  expect(occupants.positionOf(pose.key)?.toArray()).toEqual([2,4,-3]);
  expect(character).toHaveBeenCalledTimes(1);
 }finally{occupants.dispose();}
});
