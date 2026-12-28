import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readDff} from '../src/assets/dff';
import {indexFlyingHandling} from '../src/assets/flyingHandling';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {AircraftImpactFrame} from '../src/simulation/AircraftImpactFrame';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {Simulation} from '../src/simulation/Simulation';
import * as props from '../src/simulation/vehiclePropContacts';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});

async function andromada(){
 const data=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
 const definitions=readVehicleIde(data('vehicles.ide')).records,vehicle=definitions.find(v=>v.id===592)!;
 const cfg=readHandling(data('handling.cfg'));
 const model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'));
 const sim=new Simulation();
 onTestFinished(()=>sim.dispose());
 const plane=new WorldPlane(sim,new Scene(),{
  vehicle,model,collision:model.embeddedCollisions![0],collisionSource:undefined,
  handling:handlingForWorldVehicle(cfg.records.find(h=>h.name===vehicle.handling)!),
  flyingHandling:indexFlyingHandling(cfg.supplements).get(vehicle.handling),vtolFlyingHandling:undefined,
  animGroup:undefined,plate:undefined,supplements:[],textures:[],dictionaryNames:[],missingTextures:[],notices:[],repaired:[],
 },{x:40,y:25,z:11});
 onTestFinished(()=>plane.dispose());
 plane.startsInAir();
 plane.missionCar=true;
 return {plane,sim,cfg,definitions};
}

test('Andromada ramp contacts read a matched pair of pre-solver speeds, including while held',async()=>{
 const {plane,sim}=await andromada();
 plane.propFor=()=>undefined;
 const body=plane.body,frame=new AircraftImpactFrame();
 const fleet={planes:new Set([plane]),cars:new Set<never>(),bikes:new Set<never>(),boats:new Set<never>(),trains:new Set<never>()};
 const contacts=vi.spyOn(props,'resolveVehicleProps');
 onTestFinished(()=>contacts.mockRestore());
 for(const mode of ['shared','standalone','frozen']){
  plane.frozen=mode==='frozen';
  plane.aircraftImpacts=mode==='standalone'?undefined:frame;
  plane.controlMovingComponent(plane.movingComponent.angle/2500+.02);
  plane.beforeStep(1/60,{throttle:0,pitch:0,roll:0,rudder:0,brake:false});
  // A late control write before the shared capture must win over beforeStep.
  if(mode==='shared'){
   body.setLinvel({x:0,y:1,z:0},true);
   body.setAngvel({x:.2,y:0,z:0},true);
  }
  plane.aircraftImpacts?.capture(fleet);
  const pre=body.linvel(),preTurn=body.angvel();
  sim.world.step();
  // Stand in for a collision that changed the plane's spin in this step.
  if(!plane.frozen)body.setAngvel({x:-.5,y:0,z:0},true);
  plane.afterStep();
  expect(contacts).toHaveBeenCalledTimes(1);
  expect(contacts.mock.calls[0][0],mode).toMatchObject({pre,preTurn,componentOnly:true});
  contacts.mockClear();
 }
});

test.each(['Greenwood','fixed surface'])('a rising ramp alone gives the dynamic Andromada a damage record against a %s',async target=>{
 const {plane,sim,cfg,definitions}=await andromada(),world=sim.world;
 const frame=plane.aircraftImpacts=new AircraftImpactFrame(),cars=new Set<WorldCar>();
 plane.controlMovingComponent(1);
 plane.afterStep();
 // Locate the rear triangle at full extension. Both chassis start stationary.
 const mesh=[...plane['physical'].sources.values()].find(s=>s.kind==='mesh')!.mesh;
 const centres:number[][]=[];
 mesh.materials.forEach((surface,t)=>{
  if(surface!==65)return;
  const [a,b,c]=mesh.indices.slice(t*3,t*3+3);
  centres.push([0,1,2].map(k=>(mesh.positions[a*3+k]+mesh.positions[b*3+k]+mesh.positions[c*3+k])/3));
 });
 const [x,y,z]=centres.sort((a,b)=>a[1]-b[1])[0],p=plane.body.translation();
 const lip={x:p.x+x,y:p.y+z,z:p.z-y};
 if(target==='Greenwood'){
  const vehicle=definitions.find(v=>v.id===492)!,id=cfg.records.findIndex(r=>r.name===vehicle.handling);
  const handling=prepareHandling(cfg.records[id],id),model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'));
  const car=installNativeVehicleBody(world,model.embeddedCollisions![0],handling,{
   position:{x:lip.x,y:lip.y+.76,z:lip.z+1},rotation:{x:0,y:0,z:0,w:1},
  },{friction:0,restitution:0});
  cars.add(Object.assign(Object.create(WorldCar.prototype),{car,assets:{handling},recordingSlot:-1,input:{suspension:{}}}));
 }else world.createCollider(RAPIER.ColliderDesc.ball(.25).setTranslation(lip.x,lip.y+.26,lip.z));
 plane.controlMovingComponent(.96);
 frame.capture({planes:new Set([plane]),cars,bikes:new Set(),boats:new Set(),trains:new Set()},undefined,world);
 world.step();
 frame.collect();
 const hit=plane.rotorDamageRecord!;
 expect(frame.motion(plane.body)?.move).toMatchObject({x:0,y:0,z:0});
 expect(hit.intensity).toBeGreaterThan(0);
 expect(hit.normal.y).toBeLessThan(0);
 expect(hit.piece).toBe(0);
 expect(plane.body.linvel().y).toBeLessThan(0);
 for(const car of cars){
  expect(hit.other.parent()).toBe(car.body);
  expect(frame.moving.impact(plane.body,car.body)?.intensity).toBe(hit.intensity);
  expect(car.body.linvel().y).toBeGreaterThan(0);
 }
 plane.afterStep();
 expect(plane.health).toBe(1000);
 plane.beforeStep(1/60,{throttle:0,pitch:0,roll:0,rudder:0,brake:false},undefined,true);
 expect(plane.health).toBeLessThan(1000);
 expect(plane.rotorDamageRecord).toBeUndefined();
});
