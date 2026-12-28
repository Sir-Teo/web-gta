import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Matrix4,Object3D,Scene,SkinnedMesh,Vector3} from 'three';
import {expect,test} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {NativeCharacter,type CharacterSource} from '../src/render/NativeCharacter';
import {VehicleOccupants} from '../src/render/VehicleOccupants';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {publishedArchiveEntry} from './publishedArchiveEntry';

async function soldier(){
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('swat')!);
 const source:CharacterSource={model:readDff(await publishedArchiveEntry('army.dff')),textures:[],convention:'san-andreas-ped',
  clip:loco.walk.clip,track:loco.walk.track!,...loco};
 return {source,pack};
}

test('09A8 changes four NPC skin matrices only and restores them on view reuse',async()=>{
 await RAPIER.init();
 const {source}=await soldier();
 const actor=new Simulation(),view=new NativeCharacter(source),other=new NativeCharacter(source);
 try{
  actor.player.grounded=true;actor.placePlayerFeet(4,6,-2);
  const ped={actor,view,missingBodyPart:undefined as number|undefined};
  const crowd:WorldPedestrians=Object.assign(Object.create(WorldPedestrians.prototype),{people:[ped]});
  // Read Three's skin palette directly, without drawing a frame.
  const palette=(character:NativeCharacter)=>{
   character.root.updateMatrixWorld(true);
   const result=new Map<number,Matrix4>();
   character.root.traverse(node=>{
    if(!(node instanceof SkinnedMesh))return;
    const skin=node.skeleton;skin.update();
    skin.bones.forEach((bone,i)=>{
     const id=source.model.frames[bone.userData.nativeFrame].hanim!.id;
     result.set(id,new Matrix4().fromArray(skin.boneMatrices!,16*i));
    });
   });
   return result;
  };
  crowd.render(1);other.update(actor,1);
  const original=palette(view),spheres=view.hitSpheres(),pose=[5,8,6,7].map(id=>view.boneMatrix(id));
  expect(spheres.length).toBeGreaterThan(0);
  const revision=view.shadowPoseRevision;
  ped.missingBodyPart=2;crowd.render(1);
  expect(view.shadowPoseRevision).toBeGreaterThan(revision);
  const hidden=palette(view);
  expect([...hidden.keys()].filter(id=>!hidden.get(id)!.equals(original.get(id)!)).sort()).toEqual([5,6,7,8]);
  for(const id of [5,8,6,7]){
   const matrix=hidden.get(id)!;
   expect(matrix.getMaxScaleOnAxis()).toBe(0);
   expect(new Vector3().setFromMatrixPosition(matrix).distanceTo(view.bonePosition(id)!)).toBeLessThan(.00001);
  }
  expect([5,8,6,7].map(id=>view.boneMatrix(id))).toEqual(pose);
  expect(view.hitSpheres()).toEqual(spheres);
  expect(palette(other)).toEqual(original);
  crowd.render(1);expect(palette(view)).toEqual(hidden);
  ped.missingBodyPart=undefined;crowd.render(1);expect(palette(view)).toEqual(original);
 }finally{view.dispose();other.dispose();actor.dispose();}
});

test('a new rider reusing the same seat and model gets the original skin bindings',async()=>{
 const {source,pack}=await soldier();
 const views=new Map<string,{view:NativeCharacter}>();
 const catalog={models:[source],animations:{car_sit:pack.animations.find(c=>c.name.toLowerCase()==='car_sit')!}};
 const occupants:VehicleOccupants=Object.assign(Object.create(VehicleOccupants.prototype),{scene:new Scene(),views,catalog});
 const car={car:{root:new Object3D(),body:{handle:1}},contactBrightness:()=>1};
 const seat={key:'script:1:driver',model:0,driver:true,car,local:{x:2,y:3,z:4},clip:'car_sit',seconds:0};
 try{
  occupants.update([seat]);
  const view=views.get(seat.key)!.view,head=occupants.headOf(seat.key)!;
  const mesh=view.root.getObjectByProperty('isSkinnedMesh',true) as SkinnedMesh;
  const index=mesh.skeleton.bones.findIndex(b=>source.model.frames[b.userData.nativeFrame].hanim?.id===5);
  const binding=()=>mesh.skeleton.boneInverses[index];
  const original=binding().clone();expect(original.getMaxScaleOnAxis()).toBeGreaterThan(0);
  occupants.update([{...seat,headMissing:true}]);
  expect(binding().getMaxScaleOnAxis()).toBe(0);
  expect(occupants.headOf(seat.key)).toEqual(head);
  occupants.update([seat]);
  expect(views.get(seat.key)!.view).toBe(view);
  expect(binding()).toEqual(original);
 }finally{occupants.dispose();}
});
