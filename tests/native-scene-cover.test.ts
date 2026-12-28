import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {readCol} from '../src/assets/col';
import {readDff} from '../src/assets/dff';
import {readIpl} from '../src/assets/ipl';
import type {ScenePart} from '../src/assets/scene';
import {installNativeScene} from '../src/simulation/nativeScene';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
async function sunsetBuilding():Promise<ScenePart>{
 const name='sunset07_law2',sourceName='law2_stream2.ipl',collisionSource='law2_2.col';
 const placement=readIpl(await publishedArchiveEntry(sourceName)).instances[171];
 expect(placement.modelId).toBe(6364);
 const collision=readCol(await publishedArchiveEntry(collisionSource)).find(c=>c.name.toLowerCase()===name)!;
 expect(collision).toBeDefined();
 return {name,model:readDff(await publishedArchiveEntry(name+'.dff')),collision,collisionSource,
  placements:[placement],sourceRefs:[{format:'binary',namespace:'primary',sourceName,index:171}],
  dictionaryNames:[],textures:[],notices:[]};
}

test('Sunset cover follows the real IPL, independent of camera and distant model origin',async()=>{
 const part=await sunsetBuilding(),world=new RAPIER.World({x:0,y:-9.81,z:0});
 const scene=installNativeScene(world,new Scene(),[part],{datasetIdentity:'LAw2'});
 const near=()=>scene.coverPointsNear(577,-1315,13,2);
 try{
  const points=near();
  expect(points).toEqual([
   {key:expect.any(String),x:577.042724609375,y:-1315.388916015625,z:12.506471633911133,type:2,dir:5},
   {key:expect.any(String),x:575.7125244140625,y:-1314.4554443359375,z:12.506471633911133,type:1,dir:199},
  ]);
  const {x,y,z}=points[0];
  expect(scene.buildingCoverForPlayer(x,y,z).map(p=>p.type)).toEqual([2,1,0]);
  const bounds=part.collision!.bounds;
  const [cx,cy,cz]=part.placements[0].position.map((v,i)=>v+bounds.center[i]);
  expect(scene.buildingCoverForPlayer(cx,cy,cz+bounds.radius+29.99)).toHaveLength(3);
  expect(scene.buildingCoverForPlayer(cx,cy,cz+bounds.radius+30.01)).toEqual([]);
  expect(points[0].key).not.toBe(points[1].key);
  expect(scene.coverPointsNear(x,y,z+4,1)).toEqual([]);
  expect(scene.coverPointsNear(x+1,y,z,1)).toEqual([]);
  expect(scene.coverPointsNear(x+.9,y,z+3.9,1)).toEqual([points[0]]);
  const key=[...scene.objectSearchPlacements(part.name)][0].key;
  for(const toggle of [scene.setModelPlacementHidden,scene.setModelPlacementTaken]){
   toggle(key,true);expect(near()).toEqual([]);
   expect(scene.buildingCoverForPlayer(x,y,z)).toEqual([]);
   toggle(key,false);expect(near()).toEqual(points);
  }
  scene.setModelPlacementCollision(key,false);expect(near()).toEqual([]);
  scene.setModelPlacementCollision(key,true);expect(near()).toEqual(points);
 }finally{scene.dispose();world.free();}
 expect(near()).toEqual([]);
});

test('late effects rotate the local direction and position once per building and skip dummies',async()=>{
 const part=await sunsetBuilding(),world=new RAPIER.World({x:0,y:-9.81,z:0});
 for(const g of part.model.geometries)g.effects=undefined;
 part.collision!.bounds={...part.collision!.bounds,center:[1,3,-2],radius:50};
 part.placements[0]={...part.placements[0],position:[10,20,30],rotation:[0,0,-Math.SQRT1_2,Math.SQRT1_2]};
 const dummy={...part,name:'dummy',nativeEntityKind:'dummy' as const,sourceRefs:undefined};
 const scene=installNativeScene(world,new Scene(),[part,dummy]);
 const near=()=>scene.coverPointsNear(10,20,30,10);
 try{
  expect(near()).toEqual([]);
  scene.supplyEffects({[part.name]:[[{type:9,position:[1,2,3],coverPoint:{type:0,direction:[0,1]}}]]});
  expect(near()).toEqual([{key:expect.any(String),x:8,y:21,z:33,type:0,dir:63}]);
  // The rotated bound centre is (7,21,28). Equality retires a building.
  expect(scene.buildingCoverForPlayer(7,21,107.99)).toEqual(near());
  expect(scene.buildingCoverForPlayer(7,21,108)).toEqual([]);
 }finally{scene.dispose();world.free();}
});
