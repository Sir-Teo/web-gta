import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import type {ColModel} from '../src/assets/col';
import {getUpObstruction,getUpPedTouchesVehicle,type GetUpCheck} from '../src/simulation/getUpVehicles';
import {NativeVehicleSectors} from '../src/simulation/nativeVehicleSectors';
import type {FleetVehicle} from '../src/simulation/WorldFleet';

beforeAll(async()=>{await RAPIER.init();});
const feet={x:0,y:0,z:0},origin={...feet,y:1};
const surface={material:0,flags:0,brightness:0,light:0};
const check=(vehicles:FleetVehicle[],other:Partial<GetUpCheck>={})=>getUpObstruction({feet,vehicles,frame:0,seed:0,...other});

function setup(){
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 return (props:object={},shape=RAPIER.ColliderDesc.ball(.5),x=0)=>{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,1,0));
  const collider=world.createCollider(shape,body);
  const model:ColModel={
   name:'test',id:400,version:3,flags:0,faceGroups:[],warnings:[],shadow:null,
   bounds:{center:[0,0,0],radius:2,min:[-2,-2,-2],max:[2,2,2]},
   spheres:[{center:[0,0,0],radius:.5,surface}],boxes:[],
   mesh:{positions:new Float32Array(),indices:new Uint32Array(),materials:new Uint8Array(),lights:new Uint8Array()},
  };
  const vehicle={car:{body},assets:{collision:model},modelFlags:0,isTrailer:false,
   nativeBody:{mass:1000,turnMass:1200},...props} as unknown as FleetVehicle;
  return {vehicle,body,collider,model};
 };
}

test('an exempt first vehicle masks the rest of the list, including when the ignored vehicle blocks',()=>{
 const make=setup(),bike=make({isBike:true,quad:false}),car=make();
 for(const v of [bike,make({quad:true})]){
  expect(check([v.vehicle,car.vehicle]).blocked).toBe(false);
  const held=check([v.vehicle,car.vehicle],{ignored:car.vehicle});
  expect(held.blocked).toBe(true);
  expect(held.source===v.vehicle).toBe(true);
  expect(check([],{ignored:v.vehicle}).blocked).toBe(false);
 }
 expect(check([car.vehicle,bike.vehicle]).blocked).toBe(true);
 expect(check([car.vehicle],{standingOn:car.body}).blocked).toBe(false);
 expect(check([car.vehicle],{attachedTo:car.vehicle}).blocked).toBe(false);
 expect(check([car.vehicle],{attachedTo:car.vehicle,ignored:car.vehicle}).blocked).toBe(true);
});

test('a disabled, sensor or auxiliary shape cannot win the live hull test',()=>{
 const make=setup(),disabled=make(),sensor=make(),wheel=make({nativeBody:{sources:new Map()}}),hidden=make(),car=make();
 disabled.body.setEnabled(false);sensor.collider.setSensor(true);hidden.collider.setEnabled(false);
 expect(check([disabled.vehicle,sensor.vehicle,wheel.vehicle,hidden.vehicle,car.vehicle]).source===car.vehicle).toBe(true);
 expect(check([],{frame:3,ignored:disabled.vehicle})).toEqual({blocked:true,source:undefined});
});

test('the broad bound and sphere are strict while box contact includes tangency',()=>{
 const make=setup(),sphere=make({},RAPIER.ColliderDesc.ball(.5),.75),box=make({},RAPIER.ColliderDesc.cuboid(.5,.5,.5),.75);
 expect(check([sphere.vehicle]).blocked).toBe(false);
 expect(check([box.vehicle]).blocked).toBe(true);
 box.model.bounds.radius=.5;
 expect(check([box.vehicle]).blocked).toBe(false);
 box.model.bounds.center[0]=-.25;
 expect(check([box.vehicle]).blocked).toBe(true);
});

test.each([{modelFlags:8},{modelId:539},{isTrailer:true}])('the first live hit can fail its base COL test for %j',props=>{
 const make=setup(),first=make(props),car=make();
 first.model.spheres.length=0;
 expect(check([first.vehicle,car.vehicle])).toEqual({blocked:false,source:undefined});
 car.model.spheres.length=0;
 expect(check([car.vehicle]).blocked).toBe(true);
 first.model.boxes.push({min:[-.2,-.2,.92],max:[.2,.2,.99],surface});
 expect(check([first.vehicle]).blocked).toBe(true);
});

test('the upright base COL includes the lowest sphere and the top sphere, with strict triangle edges',()=>{
 const {model,vehicle}=setup()({modelFlags:8});
 model.spheres=[{center:[0,0,-.58],radius:.05,surface}];
 expect(getUpPedTouchesVehicle(origin,vehicle)).toBe(true);
 model.spheres[0].center[2]=-.61;
 expect(getUpPedTouchesVehicle(origin,vehicle)).toBe(false);
 model.mesh.positions=new Float32Array([-1,-1,.94,1,-1,.94,0,1,.94]);
 model.mesh.indices=new Uint32Array([0,1,2]);
 expect(getUpPedTouchesVehicle(origin,vehicle)).toBe(true);
 model.mesh.positions=new Float32Array([.35,-1,-1,.35,1,-1,.35,0,2]);
 expect(getUpPedTouchesVehicle(origin,vehicle)).toBe(false);
});

test('the ignored vehicle alone holds a ped for seven phases, without becoming the damage source',()=>{
 const {model,vehicle}=setup()();
 model.spheres.length=0;
 for(let frame=0;frame<16;frame++){
  expect(check([],{ignored:vehicle,frame,seed:5})).toEqual({blocked:frame%8!==6,source:undefined});
 }
});

test('placement can find vehicles beyond both map edges while the ordinary ped scanner stays clipped',()=>{
 const sectors=new NativeVehicleSectors<string>();
 for(const x of [-3001,3001]){
  const point={x,y:10};
  sectors.update(String(x),point,.25);
  expect(sectors.scan(point,.25)).toEqual([]);
  expect(sectors.placementCandidates(point,.25)).toEqual([String(x)]);
 }
});

test('float32 subtraction keeps the .2 m live sphere just inside the .25 m query',()=>{
 const make=setup(),rounded=make({},RAPIER.ColliderDesc.ball(.2),.45);
 expect(check([rounded.vehicle]).blocked).toBe(true);
 const tangent=make({},RAPIER.ColliderDesc.ball(.25),.5);
 expect(check([tangent.vehicle]).blocked).toBe(false);
});
