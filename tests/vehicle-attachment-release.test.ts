import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {expect,test,vi} from 'vitest';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldBike} from '../src/simulation/WorldBike';
import {vehicleAttachmentRelease} from '../src/simulation/vehicleAttachmentRelease';

const linear={x:1,y:2,z:3},spin={x:.125,y:.5,z:-.25};
function car(modelId:number,rotation=new Quaternion(),previous=0,angle=previous):WorldCar{
 const body={rotation:()=>rotation,linvel:()=>linear,angvel:()=>spin,translation:()=>new Vector3(),velocityAtPoint:()=>linear,bodyType:()=>RAPIER.RigidBodyType.Dynamic};
 return Object.assign(Object.create(WorldCar.prototype),{
  modelId,car:{body},movingComponent:{angle,previous:angle},lastLoadAngle:previous,canBeDamaged:false,mass:1500,stepBodyContacts:new Set()
 });
}

const axis=(x:number,z:number,vertical:number)=>new Quaternion().setFromAxisAngle(new Vector3(x,0,z),Math.asin(vertical));
test.each([[1,0],[0,-1]])('ordinary vehicle tip uses strict absolute .707 on axis (%i,0,%i)',(x,z)=>{
 const child=car(492);
 for(const sign of [1,-1]){
  expect(vehicleAttachmentRelease(car(443,axis(x,z,sign*.707)),child)).toBeUndefined();
  expect(vehicleAttachmentRelease(car(443,axis(x,z,sign*.70701)),child)).toBe('tip');
 }
 // Upside-down with both lateral axes level does not meet either test.
 expect(vehicleAttachmentRelease(car(443,new Quaternion(1,0,0,0)),child)).toBeUndefined();
});

test('special carriers eject by previous physical angle even after the pad has read the new angle',()=>{
 const child=car(492),random=vi.spyOn(Math,'random').mockReturnValue(.75);
 try{
  const result=(model:number,previous:number,angle:number)=>vehicleAttachmentRelease(car(model,undefined,previous,angle),child);
  const planar={velocity:{x:1.25,y:2,z:2.75},turn:spin};
  expect(result(406,0,1)).toEqual({velocity:{...planar.velocity,y:3},turn:spin});
  expect(result(406,2,1)).toEqual(planar);
  expect(result(406,1,1)).toBeUndefined();
  expect(result(406,1,0)).toBeUndefined();
  expect(result(530,0,1)).toBeUndefined();
  expect(result(530,1,0)).toEqual(planar);
  expect(result(530,0,0)).toBeUndefined();
  child.frozen=true;
  expect(result(406,0,1)).toEqual({velocity:{x:0,y:0,z:0},turn:{x:0,y:0,z:0}});
  expect(random).toHaveBeenCalledTimes(3);
 }finally{random.mockRestore();}
});

function hit(target:WorldCar,intensity:number,fixed=true){
 target['collisionDamage']({intensity,normal:{x:1,y:0,z:0},other:{parent:()=>({isFixed:()=>fixed})}} as Parameters<WorldCar['collisionDamage']>[0]);
}

test('only the winning building impact on the attached child counts, and SkipPhysics clears it',()=>{
 const fork=car(530),child=car(492);
 // The script can attach immediately after a collision on a free vehicle.
 hit(child,150);
 expect(vehicleAttachmentRelease(fork,child)).toBeUndefined();
 expect(vehicleAttachmentRelease(car(406),child)).toBeDefined();
 hit(child,151,false);
 expect(vehicleAttachmentRelease(fork,child)).toBeUndefined();
 hit(child,151);
 expect(vehicleAttachmentRelease(fork,child)).toBeDefined();
 child['collisionDamage'](undefined);
 expect(vehicleAttachmentRelease(fork,child)).toBeUndefined();
 hit(child,151);
 child.skipScriptPhysics();
 expect(vehicleAttachmentRelease(fork,child)).toBeUndefined();
});

test('loaders replace ordinary tip with the carrier impact tests, even when damage-proof',()=>{
 const child=car(492),dumper=car(406,axis(1,0,.9));
 expect(vehicleAttachmentRelease(dumper,child)).toBeUndefined();
 hit(dumper,1);
 expect(vehicleAttachmentRelease(dumper,child)).toBeUndefined();
 hit(dumper,1.01);
 expect(vehicleAttachmentRelease(dumper,child)).toBeDefined();
 dumper['collisionDamage'](undefined);
 expect(vehicleAttachmentRelease(dumper,child)).toBeUndefined();
});

test('a 523 on a 406 responds to a building hit but ignores a fixed prop at the same intensity',()=>{
 const dumper=car(406),body={isEnabled:()=>true,translation:()=>new Vector3(),linvel:()=>linear,bodyType:()=>RAPIER.RigidBodyType.Dynamic};
 const sources=new Map(),contact={intensity:1,normal:{x:1,y:0,z:0},other:{handle:5,parent:()=>null}};
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),{
  modelId:523,body,canBeDamaged:false,assets:{handling:{values:{mass:500}}},loadSources:sources,strongestCollision:()=>contact
 });
 for(const entityKind of ['object','building']){
  sources.set(5,{entityKind});
  bike['stepVelocity']={x:0,y:0,z:0};
  bike['collisionKnockOff'](undefined);
  expect(!!vehicleAttachmentRelease(dumper,bike)).toBe(entityKind==='building');
 }
 bike.skipScriptPhysics();
 expect(vehicleAttachmentRelease(dumper,bike)).toBeUndefined();
});
