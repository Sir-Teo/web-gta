import RAPIER from '@dimforge/rapier3d-compat';
import type {WorldBike} from './WorldBike';
import type {WorldBoat} from './WorldBoat';
import type {WorldCar} from './WorldCar';
import type {Simulation} from './Simulation';
import {isVehicleCollisionPart} from './nativeVehicleBody';
import {CAR_MESH_SOLVER_GROUPS,CAR_SOLVER_GROUPS,PED_SOLVER_GROUPS} from './solverGroups';

type V3={x:number;y:number;z:number};
/** Front left, front right, rear left, rear right in CarEntry order (native 10, 8, 11, 9). */
export type ExitDoor=0|1|2|3;
export function oppositeExitDoor(door:ExitDoor):ExitDoor{return ([1,0,3,2] as const)[door];}

/** LeaveCar::CreateNextSubTask (Android 0x63a064, 0x63a4d4–590).
 * The target door can change while the passenger pointer stays in its original slot. */
export function selectExitDoor(door:ExitDoor,clear:(d:ExitDoor)=>boolean,occupied:(d:ExitDoor)=>boolean,
 entering:(d:ExitDoor)=>boolean,tandem:boolean,hasNode:(d:ExitDoor)=>boolean){
 if(clear(door))return door;
 const other=oppositeExitDoor(door);
 if(!(tandem&&other%2===1)&&(occupied(other)||entering(other)))return;
 if(hasNode(other)&&clear(other))return other;
}

const doorSphere=new RAPIER.Ball(.35),bodySphere=new RAPIER.Ball(.4);
const pedHeights=[-.2,.2,.6];
const identity={x:0,y:0,z:0,w:1},down={x:0,y:-1,z:0},up={x:0,y:1,z:0};
const flags=RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
type Collider=RAPIER.Collider;
export type ExitSurface=(c:Collider)=>'building'|'object'|'dummy'|'unknown'|undefined;
function vehicle(c:Collider){
 const group=c.solverGroups();
 return group===CAR_SOLVER_GROUPS||group===CAR_MESH_SOLVER_GROUPS||isVehicleCollisionPart(c);
}

/** Probes are in renderer world space. The model bounds and points passed
 * to WorldCar.worldPoint use the model's native (right, forward, up) axes. */
export class CarExitSpace{
 constructor(private sim:Simulation,private car:WorldCar|WorldBike|WorldBoat,private surface?:ExitSurface){}
 private obstacle=(c:Collider)=>c.solverGroups()!==PED_SOLVER_GROUPS&&this.surface?.(c)!=='dummy';
 private solid=(c:Collider)=>this.obstacle(c)&&!vehicle(c);
 private buildingOrVehicle=(c:Collider)=>this.obstacle(c)&&this.surface?.(c)!=='object';
 private ray(from:V3,direction:V3,range:number){
  return this.sim.world.castRay(new RAPIER.Ray(from,direction),range,true,flags,undefined,this.sim.playerCollider,this.car.car.body,this.solid);
 }
 private blocked(from:V3,to:V3){
  return !!this.ray(from,{x:to.x-from.x,y:to.y-from.y,z:to.z-from.z},1);
 }
 private intersects(point:V3,shape:RAPIER.Shape,filter:(c:Collider)=>boolean){
  return !!this.sim.world.intersectionWithShape(point,identity,shape,flags,undefined,this.sim.playerCollider,this.car.car.body,filter);
 }
 /** CCarEnterExit::IsRoomForPedToLeaveCar (0x64cb7c). A nearby vehicle
  * blocks the sphere, but cannot serve as ground or block the seat ray. */
 clear(door:ExitDoor,at:V3,overAir=false){
  const car=this.car;
  if('boatHandling' in car)return false;
  const frame='backSeat' in car?(door>=2?car.backSeat():car.seat()):
   car.car.nativeFramePosition(door>=2?'ped_backseat':'ped_frontseat');
  if(!frame)return false;
  const start=car.worldPoint({...frame,x:door%2?frame.x:-frame.x}),end={...at};
  const q=car.car.body.rotation();
  if(1-2*(q.x*q.x+q.z*q.z)<0){start.y+=.5;end.y+=.5;}
  if('backSeat' in car&&!car.quad){
   // Type 9 raises the end of the ray by .2, then the centre of
   // the clearance sphere another .35. The quad uses car probes.
   if(this.blocked(start,{...end,y:end.y+.2}))return false;
   end.y+=.55;
  }else{
   const x=end.x-start.x,z=end.z-start.z,scale=.35/(Math.hypot(x,z)||1);
   if(this.blocked(start,{x:end.x+x*scale,y:end.y,z:end.z+z*scale}))return false;
  }
  if(this.intersects(end,doorSphere,this.obstacle))return false;
  const roof=this.ray(end,up,Math.max(0,1000-end.y));
  if(roof&&roof.timeOfImpact>0&&roof.timeOfImpact<.6)return false;
  if(overAir||[417,447,460,539].includes(car.modelId))return true;
  const support=this.ray(end,down,Math.max(0,1000+end.y));
  return !!support;
 }
 /** Sample the landing surface from the doorway itself, so a roof or a
  * nearby walker cannot turn into a step up. Keep the fall for long drops. */
 ground(at:V3){
  const q=this.car.car.body.rotation(),from=1-2*(q.x*q.x+q.z*q.z)<0?{...at,y:at.y+.5}:at;
  const hit=this.ray(from,down,6);
  return hit?from.y-hit.timeOfImpact:undefined;
 }
 /** CPedPlacement::FindZCoorForPed (0x5b4454). Test both verticals
  * against buildings, vehicles and dummies. Native +Y is world -Z. */
 dragGround(origin:V3){
  let ground=-100;
  for(const d of [0,.1]){
   const from={x:origin.x+d,y:origin.y+.5,z:origin.z-d};
   const hit=this.sim.world.castRay(new RAPIER.Ray(from,down),100.5,true,flags,undefined,
    this.sim.playerCollider,undefined,c=>c.solverGroups()!==PED_SOLVER_GROUPS&&this.surface?.(c)!=='object');
   if(hit)ground=Math.max(ground,from.y-hit.timeOfImpact);
  }
  return ground>-99?ground:undefined;
 }
 /** SetPedOut rechecks the final position after the car door has moved
  * (0x647ffc–6482c8). The caller supplies a ped origin, not feet. */
 obstructed(origin:V3){
  return this.intersects({...origin,y:origin.y+.2},bodySphere,this.buildingOrVehicle)||
   this.intersects({...origin,y:origin.y-.2},bodySphere,this.buildingOrVehicle)||
   this.blocked(this.car.car.body.translation(),origin);
 }
 /** The door check deliberately ignores pedestrians. At handoff, publishing
  * two walkers at the same position can strand one on top of the other. */
 occupiedLanding(origin:V3){
  return this.intersects(origin,doorSphere,c=>c.solverGroups()===PED_SOLVER_GROUPS);
 }
 /** A stationary walker can still occupy the shared bus door. Resolve the
  * overlap along the vehicle first, without placing anyone on a roof or
  * stepping off the pavement. Two browser pedestrian radii are 0.60 m. */
 besideWalker(foot:V3){
  const end=this.car.worldPoint({x:0,y:1,z:0}),start=this.car.car.body.translation();
  const along={x:end.x-start.x,z:end.z-start.z};
  for(const d of [-.7,.7,-1.4,1.4]){
   const point={x:foot.x+along.x*d,y:foot.y+1,z:foot.z+along.z*d};
   const y=this.ground(point);
   if(y===undefined||Math.abs(y+.03-foot.y)>.35)continue;
   const origin={...point,y:y+1.03};
   if(!this.occupiedLanding(origin)&&!this.obstructed(origin)&&
    !this.blocked({...foot,y:foot.y+1},origin))return {...point,y:y+.03};
  }
 }
 /** PositionPedOutOfCollision (0x587eb4–588524). Preserve candidate order:
  * original side, ends, far side corners, then the roof. */
 *placements(door:ExitDoor|undefined,at:V3,local:V3,other?:V3){
  const car=this.car,{min,max}=car.assets.collision.bounds,v=car.car.body.translation(),q=car.car.body.rotation();
  const roll=Math.abs(2*(q.x*q.y+q.w*q.z));
  if(roll>=.8)yield {x:v.x,y:v.y+max[0]+1,z:v.z,onTop:true};
  else if(door!==undefined)yield at;
  if(other)yield other; // CPed::PositionPedOutOfCollision retries the opposite bike door first.
  const x=door!==undefined&&door%2?max[0]+.355:min[0]-.355+Math.max(max[2],-min[2])*roll;
  yield car.worldPoint({...local,x});
  for(let i=0;i<4;i++)yield car.worldPoint({x,y:min[1]+(max[1]-min[1])*i/3,z:0});
  yield car.worldPoint({x:0,y:min[1]-.355,z:0});
  yield car.worldPoint({x:0,y:max[1]+.355,z:0});
  yield car.worldPoint({x:-x,y:min[1],z:0});
  yield car.worldPoint({x:-x,y:max[1],z:0});
  if('boatHandling' in car||door===undefined&&'backSeat' in car&&!car.quad)return;
  const roof=car.worldPoint({x:0,y:0,z:max[2]});
  yield {x:roof.x,y:roof.y+1,z:roof.z,onTop:true};
 }
 /** FindZCoorForPed (0x5b44cc) checks two columns, including dummies and vehicles. */
 private nodeFoot(node:V3){
  let ground=-99;
  for(const offset of [0,.1]){
   const top={x:node.x+offset,y:node.y+.5,z:node.z-offset};
   const hit=this.sim.world.castRay(new RAPIER.Ray(top,down),100.5,true,flags,undefined,this.sim.playerCollider,undefined,
    c=>c.solverGroups()!==PED_SOLVER_GROUPS&&this.surface?.(c)!=='object');
   if(hit)ground=Math.max(ground,top.y-hit.timeOfImpact);
  }
  return {...node,y:ground>-99?ground+.03:node.y-1};
 }
 forcedFoot(door:ExitDoor,at:V3,local:V3,fallback?:(at:V3)=>V3|undefined,other?:V3){
  const foot=this.findForcedFoot(door,at,local,fallback,other);
  if(foot)return foot;
  const v=this.car.car.body.translation();
  return {x:v.x,y:v.y-1,z:v.z};
 }
 /** LeaveBoat passes door zero (no door). The first clearance point
  * keeps the original driver height and longitudinal seat position. */
 forcedBoatFoot(local:V3,fallback?:(at:V3)=>V3|undefined){
  return this.findForcedFoot(undefined,this.car.worldPoint(local),local,fallback);
 }
 /** KnockOffBike reaches the sweep before it sets the door (0x4eb3e4).
  * With no candidate or nearby path node the rider keeps the seat. */
 forcedBikeFoot(at:V3,local:V3){
  return this.findForcedFoot(undefined,at,local,this.sim.nearestPedNode);
 }
 /** PositionPedOutOfCollision tests the three pedestrian model spheres, then LOS.
  * The browser starts walkers at their feet, so check the settled height too. */
 private findForcedFoot(door:ExitDoor|undefined,at:V3,local:V3,fallback?:(at:V3)=>V3|undefined,other?:V3){
  const body=this.car.car.body,v=body.translation();
  for(const point of this.placements(door,at,local,other)){
   if(this.blocked(v,point))continue;
   const hit='onTop' in point?undefined:this.ray(point,down,Math.max(0,1000+point.y));
   // A blocked boat exit is resolved at the ped origin. Never settle
   // him on the seabed when the water is deeper than the driver's feet.
   const water='boatHandling' in this.car?this.car.waterLevel?.(point.x,-point.z):undefined;
   const floor=hit?point.y-hit.timeOfImpact:undefined;
   const y=floor!==undefined&&(water===undefined||floor>=water-.5)?floor+.03:point.y-1;
   const origin=Math.max(point.y,y+1);
   if(pedHeights.some(dy=>this.intersects({...point,y:origin+dy},doorSphere,()=>true)))continue;
   if(origin>y+1&&pedHeights.some(dy=>this.intersects({...point,y:y+1+dy},doorSphere,()=>true)))continue;
   if(body.isDynamic()){
    body.setLinvel({x:0,y:-.05*50,z:0},true);
    if(door===undefined)body.setAngvel({x:0,y:0,z:0},true);
   }
   return {x:point.x,y,z:point.z};
  }
  const node=fallback?.(v);
  if(!node)return;
  if(body.isDynamic()){
   body.setLinvel({x:0,y:.02*50,z:0},true);
   if('boatHandling' in this.car)body.setAngvel({x:0,y:0,z:0},true);
  }
  return this.nodeFoot(node);
 }
}
