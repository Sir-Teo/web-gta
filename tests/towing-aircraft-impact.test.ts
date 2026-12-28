import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {aircraftImpactIntensity,strongestAircraftVehicleImpact,type AircraftImpactMotion} from '../src/simulation/nativeAircraftImpact';

beforeAll(async()=>{await RAPIER.init();});
const zero={x:0,y:0,z:0},left={...zero,x:-1},right={...zero,x:1};
const tractor:AircraftImpactMotion={mass:2000,turnMass:4000,center:left,move:{...zero,x:10},turn:zero,towedMass:3000,heavy:true};
const heli:AircraftImpactMotion={mass:6000,turnMass:12000,center:right,move:zero,turn:zero,heavy:true};

test('a tractor initiating the collision replaces the aircraft heavy factor for both mass terms',()=>{
 const point={...zero,y:2};
 // The tractor remains heavy. The opposing helicopter uses (2000+3000)/2000.
 const tractorInverse=(1/2000+4/4000)/2,heliInverse=(1/6000+4/12000)/2.5;
 const expected=Math.fround(10/50*1.05/(tractorInverse+heliInverse));
 expect(aircraftImpactIntensity(tractor,heli,point,left)).toEqual({intensity:expected,otherIntensity:expected});
 expect(aircraftImpactIntensity(heli,tractor,point,right,true)?.intensity).toBe(expected);
 expect(aircraftImpactIntensity(tractor,{...heli,heavy:false},point,left)?.intensity).toBe(expected);
});

test('an aircraft initiating against a tractor ignores its tow link',()=>{
 const normal=Math.fround(10/50*1.05/(1/4000+1/12000));
 expect(aircraftImpactIntensity(heli,tractor,zero,right)?.intensity).toBe(normal);
 expect(aircraftImpactIntensity(tractor,heli,zero,left,true)?.intensity).toBe(normal);
 expect(aircraftImpactIntensity({...tractor,towedMass:undefined},heli,zero,left)?.intensity).toBe(normal);
});

test('only the dynamic vehicle initiates against direct playback',()=>{
 const recordedHeli={...heli,recorded:true},recordedTractor={...tractor,recorded:true};
 const towing=Math.fround(10/50*1.05/(1/4000+1/15000));
 const normal=Math.fround(10/50*1.05/(1/4000+1/12000));
 for(const flipped of [false,true]){
  expect(aircraftImpactIntensity(recordedHeli,tractor,zero,right,flipped)?.intensity).toBe(towing);
  expect(aircraftImpactIntensity(recordedTractor,heli,zero,left,flipped)?.intensity).toBe(normal);
  expect(aircraftImpactIntensity(recordedHeli,recordedTractor,zero,right,flipped)).toBeUndefined();
 }
});

test('both readers of a solved contact use the same initiator',()=>{
 const world=new RAPIER.World(zero);
 onTestFinished(()=>world.free());
 function install({center,move,mass}:AircraftImpactMotion){
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(center.x,0,0));
  body.setLinvel(move,true);
  return world.createCollider(RAPIER.ColliderDesc.ball(1).setMass(mass),body);
 }
 const tractorBody=install(tractor),aircraftBody=install(heli);
 world.step();
 function read(a:RAPIER.Collider,b:RAPIER.Collider,self:AircraftImpactMotion,other:AircraftImpactMotion){
  let result:{flipped:boolean;intensity:number}|undefined;
  world.contactPair(a,b,(manifold,flipped)=>{
   const n=manifold.normal(),normal=flipped?n:{x:-n.x,y:-n.y,z:-n.z};
   const hit=strongestAircraftVehicleImpact(self,other,manifold,normal,0,flipped);
   if(hit)result={flipped,intensity:hit.intensity};
  });
  return result!;
 }
 const first=read(tractorBody,aircraftBody,tractor,heli),second=read(aircraftBody,tractorBody,heli,tractor);
 expect(second.flipped).toBe(!first.flipped);
 expect(first.intensity).toBe(Math.fround(10/50*1.05/(1/4000+1/(first.flipped?12000:15000))));
 expect(second.intensity).toBe(first.intensity);
});
