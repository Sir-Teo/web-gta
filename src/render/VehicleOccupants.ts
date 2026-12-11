import {Vector3,type Scene} from 'three';
import {sitClip} from '../simulation/nativeDoor';
import {openWorldPedestrians} from '../assets/worldPedestrians';
import type {NativeAnimation} from '../assets/ifp';
import {modelObject} from '../assets/ModelObjects';
import {NativeCharacter,type CharacterSource} from './NativeCharacter';
import type {WorldCar} from '../simulation/WorldCar';
import type {WorldBike} from '../simulation/WorldBike';
import type {NativePointLights} from '../world/nativePointLights';
import {nativeContactLightMultiplier,type VehicleContactLighting} from '../simulation/nativeContactLighting';
/** Native front-seat dummy is mirrored for the driver, as in GetSeatPositionInVehicle. */
export function driverSeat(car:WorldCar){const dummy=car.car.root.getObjectByName('ped_frontseat');if(!dummy)return;car.car.root.updateWorldMatrix(true,true);const seat=car.car.root.worldToLocal(dummy.getWorldPosition(new Vector3()));seat.x=-Math.abs(seat.x);return seat;}
/** The vehicle's render root and the physics handle used to identify its occupants. */
export interface OccupantVehicle extends VehicleContactLighting {car:{root:import('three').Object3D;body:{handle:number}}}
/** One NPC riding, attached to, or leaving a vehicle, pinned in its native axes. */
export interface OccupantPose {key:string;car:OccupantVehicle;model:number|string;local:{x:number;y:number;z:number};clip:string;seconds:number;animation?:NativeAnimation;
 /** Entry/exit and attached peds draw independently of the seated vehicle pass. */
 renderWithVehicle?:boolean;
 /** bInVehicle stays set during an exit until SetPedOut commits. Attachments leave it clear. */
 insideVehicle?:boolean;
 partials?:readonly {clip:string;amount:number;seconds:number;animation:NativeAnimation}[];
 /** A turn about the vertical off the vehicle's own heading (an attached ped facing its side). */
 headingOffset?:number;scorched?:boolean;gun?:{model:Parameters<typeof modelObject>[0];textures:Parameters<typeof modelObject>[1]}}
/** NPC vehicle occupants: CAR_sit/CAR_sitp in their seats, or their exit clip while leaving. */
export class VehicleOccupants {
 private catalog?:Awaited<ReturnType<typeof openWorldPedestrians>>;
 private views=new Map<string,{view:NativeCharacter;model:number|string;contactVehicle?:OccupantVehicle;contact?:number;
  gun?:{model:unknown;root:ReturnType<typeof modelObject>['root'];dispose:()=>void}}>();
 private readonly vehicleLight=new Map<OccupantVehicle,number>();
 private named=new Map<string,CharacterSource>();
 private disposed=false;
 error?:string;
 constructor(private scene:Scene,base:string){void openWorldPedestrians(base).then(c=>{if(this.disposed)return;if(!c.animations.car_sit)throw new Error('Missing native driving pose.');this.catalog=c;}).catch(e=>this.error=String(e));}
 /** A zone roster's driver for a car (CPopulation::ChooseCivilianOccupationForVehicle), asked once per car. */
 pickDriver?:(vehicle:{modelId:number;gang?:number})=>string|undefined;
 /** Kept for as long as the car itself lives: a map pruned to the cars with a pose this frame let a car whose driver
  * was between his seat and the street (the frame his jacked clip ended) choose a new driver, so the man CJ pulled
  * out stood up as someone else. */
 private assigned=new WeakMap<WorldCar|WorldBike,number|string>();
 assignedDriverModel(car:WorldCar|WorldBike){return this.assigned.get(car);}
 setDriverModel(car:WorldCar,model:number|string){this.assigned.set(car,model);}
 /** The pedestrian model a car's driver uses, shared with the ped that leaves it: chosen from the zone roster when
  * the car first shows a driver, the packaged roster index by car model otherwise. */
 driverModel(car:WorldCar|WorldBike){
  const known=this.assigned.get(car);if(known!==undefined)return known;
  const model=this.pickDriver?.(car)??(this.catalog?car.modelId%this.catalog.models.length:0);
  this.assigned.set(car,model);return model;
 }
 /** CAR_sit (CAR_Lsit in a low car) in the driver's seat of every NPC-driven car not handled elsewhere. */
 /** Drivers dead in their seats (CTaskSimpleDieInCar): CAR_dead_LHS held on its last frame. */
 private readonly deadInSeat=new WeakMap<WorldCar,boolean>();
 markDeadInSeat(car:WorldCar,dead=true,scorched=false){if(dead)this.deadInSeat.set(car,scorched);else this.deadInSeat.delete(car);}
 /** A ped who changes seats keeps its skinned view and installed animation bindings. */
 changeKey(from:string,to:string){
  const entry=this.views.get(from);if(!entry||this.views.has(to))return;
  this.views.delete(from);this.views.set(to,entry);
 }
 drivers(cars:Iterable<WorldCar>,skip:(car:WorldCar)=>boolean=()=>false):OccupantPose[]{
  const dead=this.catalog?.animations.car_dead_lhs;
  return [...cars].filter(c=>!c.disposed&&!c.occupied&&!c.driverOut&&(c.wrecked?this.deadInSeat.has(c):!!c.autopilot)&&!skip(c)).flatMap(car=>{const seat=car.seat('left');if(!seat)return [];
   const scorched=this.deadInSeat.get(car);
   if(scorched!==undefined)return [{key:`driver:${car.car.body.handle}`,car,model:this.driverModel(car),local:seat,clip:'car_dead_lhs',seconds:dead?.duration??1e6,animation:dead,scorched}];
   return [{key:`driver:${car.car.body.handle}`,car,model:this.driverModel(car),local:seat,clip:sitClip(car.modelFlags,true),seconds:0}];});
 }
 motorcycleAttackPose?:(bike:WorldBike)=>Pick<OccupantPose,'clip'|'seconds'|'animation'|'gun'>|undefined;
 motorcyclists(bikes:Iterable<WorldBike>,findClip:(block:string,name:string)=>NativeAnimation|undefined):OccupantPose[]{
  const poses:OccupantPose[]=[];
  for(const bike of bikes){
   if(!bike.ambientRider||bike.occupied||bike.disposed||!bike.root.visible)continue;
   const pose=bike.riderPose(),animation=pose.seat&&findClip(pose.block,pose.idle);
   if(!pose.seat||!animation)continue;
   const partials=pose.partials?.flatMap(layer=>{const clip=findClip(pose.block,layer.clip);return clip?[{...layer,animation:clip}]:[];});
   const attack=this.motorcycleAttackPose?.(bike);
   poses.push({key:`motorcyclist:${bike.body.handle}`,car:bike,model:this.driverModel(bike),local:pose.seat,
    ...(attack??{clip:pose.idle,seconds:pose.baseTime??(animation.duration>0?pose.time%animation.duration:0),animation,partials})});
  }
  return poses;
 }
 private source(model:number|string){
  const catalog=this.catalog!;if(typeof model==='number')return catalog.models[model%catalog.models.length];
  const loaded=this.named.get(model);if(!loaded)void catalog.character(model).then(source=>{if(!this.disposed)this.named.set(model,source);}).catch(e=>{this.error=String(e);});
  return loaded;
 }
 update(poses:readonly OccupantPose[]){
  const catalog=this.catalog;if(!catalog)return;
  const keys=new Set(poses.map(p=>p.key));
  for(const [key,entry] of this.views)if(!keys.has(key)){entry.gun?.dispose();entry.view.dispose();this.views.delete(key);}
  for(const pose of poses){
   let entry=this.views.get(pose.key);
   const contact=entry?.model===pose.model?entry.contact:undefined;
   if(entry&&(entry.model!==pose.model||(entry.gun?.model??null)!==(pose.gun?.model??null))){entry.gun?.dispose();entry.view.dispose();this.views.delete(pose.key);entry=undefined;}
   if(!entry){const source=this.source(pose.model);if(!source)continue;const view=new NativeCharacter(source);view.installVehicleClips(Object.fromEntries(['car_sit','car_sitp','car_lsit','car_sitplo'].filter(n=>catalog.animations[n]).map(n=>[n,catalog.animations[n]])));this.scene.add(view.root);entry={view,model:pose.model,contact};this.views.set(pose.key,entry);}
   entry.contactVehicle=pose.insideVehicle===false?undefined:pose.car;
   const {view}=entry;view.setScorched(!!pose.scorched);
   if(pose.animation)view.installVehicleClips({[pose.clip]:pose.animation});
   else if(!view.hasVehicleClip(pose.clip)&&catalog.animations[pose.clip])view.installVehicleClips({[pose.clip]:catalog.animations[pose.clip]});
   // Drive-by shooters keep their gun in the firing hand (officer pattern).
   if(pose.gun&&!entry.gun){
    const gun=modelObject(pose.gun.model,pose.gun.textures);gun.root.rotation.set(0,0,0);
    gun.root.traverse(obj=>{const i=obj.userData.nativeFrame;if(i!==undefined&&pose.gun!.model.frames[i].parent<0)obj.matrix.identity();delete obj.userData.nativeFrame;});
    view.hand()?.add(gun.root);entry.gun={model:pose.gun.model,root:gun.root,dispose:()=>gun.dispose()};
   }else if(!pose.gun&&entry.gun){entry.gun.dispose();entry.gun=undefined;}
   if(pose.partials)view.installVehicleClips(Object.fromEntries(pose.partials.map(layer=>[layer.clip,layer.animation])));
   view.updateVehicle({vehicle:pose.car.car.root,local:pose.local,headingOffset:pose.headingOffset,renderWithVehicle:pose.renderWithVehicle},{clip:pose.clip,seconds:pose.seconds,partials:pose.partials});
  }
 }
 setLighting(worldAmbient:readonly number[]|undefined,objectAmbient:readonly number[]|undefined,sunMultiplier:number,night:number,lights:NativePointLights){
  const samples=this.vehicleLight;
  samples.clear();
  for(const entry of this.views.values()){
   const {view,contactVehicle}=entry;
   if(contactVehicle){
    let sample=samples.get(contactVehicle);
    if(sample===undefined){sample=contactVehicle.contactBrightness(night);samples.set(contactVehicle,sample);}
    entry.contact=sample;
   }
   const brightness=entry.contact,inherited=brightness!==undefined&&worldAmbient!==undefined;
   const factor=inherited?nativeContactLightMultiplier(worldAmbient,brightness):1;
   view.setAmbient(objectAmbient,inherited?sunMultiplier*factor:1,factor,lights.area);
   view.setNight(night);
   view.setLocalLights(lights);
  }
 }
 /** The head node of the occupant drawn under `key`, in the world (renderer axes), while it is drawn. */
 headOf(key:string){return this.views.get(key)?.view.headPosition();}
 /** A seated NPC's current rendered bone, sampled after this frame's occupant pose update. */
 boneOf(key:string,id:number,out?:Vector3){const view=this.views.get(key)?.view;return view?.inVehiclePose?view.bonePosition(id,out):undefined;}
 bonePoseOf(key:string,id:number){return this.views.get(key)?.view.vehicleBonePose(id);}
 hitBoundsOf(key:string){const view=this.views.get(key)?.view;return view?.root.visible&&view.hasHitSpheres?view.hitBounds():undefined;}
 hitSpheresOf(key:string){const view=this.views.get(key)?.view;return view?.root.visible?view.hitSpheres():undefined;}
 positionOf(key:string){return this.views.get(key)?.view.root.getWorldPosition(new Vector3());}
 snapshot(){return {drivers:this.views.size,ready:!!this.catalog,error:this.error??null};}
 dispose(){this.disposed=true;for(const {view,gun} of this.views.values()){gun?.dispose();view.dispose();}this.views.clear();}
}
