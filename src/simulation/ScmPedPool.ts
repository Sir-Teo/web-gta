import type {BikeKnockOffMode} from '../engine/bikeKnockOffMode';
import type {EntryExit} from '../world/nativeEntryExits';
import {requireAsset} from '../assets/binary';
import {WEAPON} from '../combat/nativeDamageAnim';
import type {ScriptGroundPosition} from './fixedGround';
import {ScmEntityPool} from './ScmEntityPool';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
/* The peds a script creates, held for a browser whose spawning is asynchronous.
 *
 * CPopulation::AddPed builds the ped inside the command, so CREATE_CHAR's very next instruction can set its
 * health, its accuracy and where it stands. The browser has to load the model first, so ScmEntityPool carries
 * the handle across that gap and everything the script says meanwhile is run on the ped when it arrives. What
 * is here is the part that is a ped's: where it stands, which way it faces, how much health it has, and the
 * protections SET_CHAR_PROOFS grants. */
export interface ScmPedProofs{bullet:boolean;fire:boolean;explosion:boolean;collision:boolean;melee:boolean}
export interface ScriptPedPlacement extends ScriptGroundPosition{
 /** The script provided a model origin. Preserve that pose until movement can resolve any overlap. */
 recoverFromOverlap?:true;
}
export interface ScriptPedWeapon {type:number;ammo:number;rounds?:number;reload?:number}
/** Copy scalar fields only. Models and active tasks belong to the current body. */
function savedWeapon(w:ScriptPedWeapon):ScriptPedWeapon{
 const copy:ScriptPedWeapon={type:w.type,ammo:w.ammo};
 if(w.rounds!==undefined)copy.rounds=w.rounds;
 if(w.reload!==undefined)copy.reload=w.reload;
 return copy;
}
export interface ScmPedPoolHost<Ped>{
 /** The handle's identity survives switches between a rider and a body on foot. */
 assignVoice?(ped:Ped,identity:object):void;
 /** Move any pending speech to the handle before removing its old body.
  * The returned cancellation applies only if no replacement arrives. */
 holdVoice?(ped:Ped,identity:object):(()=>void)|undefined;
 /** Keep this body's scanner references alive until carry binds the replacement.
  * The returned callback drops those references if the swap fails. */
 holdScan?(ped:Ped):(()=>void)|undefined;
 currentArea?():number;
 areaOf?(ped:Ped):number|undefined;
 setArea?(ped:Ped,area:number):void;
 /** Build the ped the script asked for, or nothing when it cannot be made. */
 spawn(pedType:number,model:number|string,position:{x:number;y:number;z:number},leaving?:Ped):Promise<Ped|undefined>;
 /** CPopulation::AddPedInCar: the ped is made in a seat of a car rather than on the ground, so it never walks
  * and answers for where it is from the car it rides. */
 spawnInCar(pedType:number,model:number|string,vehicle:number,seat:number|'driver'):Promise<Ped|undefined>;
 /** Change seats on an existing body. Undefined delegates to the host's normal seat construction. */
 reseat?(ped:Ped,seat:number|'driver'):boolean|undefined;
 /** A scripted driver takes or releases the seat in command order, even while the ped model is loading. */
 scriptDriverChanged?(vehicle:number,present:boolean):void;
 /** The same, with the occupation the game would have chosen for that car, which is what the random forms ask. */
 spawnRandomInCar(vehicle:number,seat:number|'driver'):Promise<Ped|undefined>;
 /** CPed::AttachPedToEntity: the ped rides on the car at an offset in the car's own axes rather than in a seat. */
 spawnOnCar(pedType:number,model:number|string,vehicle:number,offset:{x:number;y:number;z:number},turret?:number,angleLimit?:number,headingDegrees?:number):Promise<Ped|undefined>;
 /** Place the ped's feet, with any pending ground lookup kept across model loading. */
 place(ped:Ped,position:ScriptPedPlacement):void;
 setHeading(ped:Ped,degrees:number):void;
 setAttachedHeadingLimit?(ped:Ped,side:number,limit:number):void;
 positionOf(ped:Ped):{x:number;y:number;z:number};
 headingOf(ped:Ped):number;
 healthOf(ped:Ped):number;
 setHealth(ped:Ped,health:number):void;
 armourOf?(ped:Ped):number|undefined;
 setArmour?(ped:Ped,armour:number):void;
 kill(ped:Ped,drowning?:boolean):void;
 setAccuracy(ped:Ped,accuracy:number):void;
 /** CPed::m_nWeaponShootingRate. */
 setShootingRate?(ped:Ped,rate:number):void;
 setInvulnerable(ped:Ped,enabled:boolean):void;
 /** CPed::m_nAnimGroup and SetMoveAnim (SET_ANIM_GROUP_FOR_CHAR): the named walkcycle's moves; false for a name the
  * browser has no walkcycle for. */
 setAnimGroup?(ped:Ped,group:string):boolean;
 setProofs(ped:Ped,proofs:ScmPedProofs):void;
 /** CPed::GiveWeapon on a body built again (in or out of a car): the weapon the ped held. */
 giveWeapon?(ped:Ped,weaponType:number,ammo:number,clip?:ScriptPedWeapon):void;
 clearWeapon?(ped:Ped,weaponType:number):void;
 weaponOf?(ped:Ped):ScriptPedWeapon|undefined;
 weaponSlot?(type:number):number|undefined;
 /** The rest of CPed the browser holds on the body, read off the old one and handed to the one built again: its
  * m_acquaintance (SET_CHAR_RELATIONSHIP's edits) and its decision maker. */
 carried?(ped:Ped):unknown;
 carry?(ped:Ped,carried:unknown):void;
 /** Whether the browser still holds it, and how to let it go. */
 aliveOf(ped:Ped):boolean;
 remove(ped:Ped):void;
 /** CTheScripts::CleanUpThisPed: the ped goes back to being the population manager's to remove. */
 release(ped:Ped,keepTask?:boolean):void;
 /** Before mission ownership and the handle go away, CleanUpThisPed detaches followers. */
 releaseFollower?(handle:number,ped:Ped):void;
}
/** What the script said about a ped, which answers for it until the browser has built one. */
type PopulationPassengerRide={vehicle:number;seat:number};
interface ScriptPed{pedType:number;model?:number|string;position:{x:number;y:number;z:number};heading:number;health:number;maxHealth:number;dead:boolean;
 /** The handle outlives both the walking model and its replacement in a vehicle. */
 area?:number;
 bikeKnockOffMode?:BikeKnockOffMode;
 door?:EntryExit;
 /** A blocked CREATE_CHAR_AS_PASSENGER still puts the ped in the car.
  * Seat -1 means no entry in the vehicle's passenger array. */
 ride?:{vehicle:number;seat:number|'driver';offset?:{x:number;y:number;z:number};displaced?:true};
 /** CPed::m_fArmour, which ADD_ARMOUR_TO_CHAR raises. */
 armour?:number;
 /** The anim group SET_ANIM_GROUP_FOR_CHAR named, which the ped keeps when it is built again (out of a car). */
 animGroup?:string;
 /** CPed::bKeepTasksAfterCleanUp (SET_CHAR_KEEP_TASK). */
 keepTask?:boolean;
 populationOwned?:boolean;
 /** A population driver can still use the seat's normal exit path after a script claims the ped. */
 claimedSeat?:boolean;
 /** GET_GROUP_MEMBER can name a street ped without the script ever creating or taking over its body. */
 streetReference?:boolean;
 /** What the script set on the ped that the browser keeps on its body, so that the body built when the ped gets in or
  * out of a car carries it on: CPed is one object in SA, in its car or out of it. */
 accuracy?:number;shootingRate?:number;invulnerable?:boolean;proofs?:ScmPedProofs;
 /** Only the selected weapon is equipped on the actor. Other slots remain
  * on the handle across boarding, exit, or a population reference swap. */
 weapon?:ScriptPedWeapon&{holstered?:boolean};
 stowed?:Map<number,ScriptPedWeapon>;
 /** Only the selection and its total are saved. The magazine stays in its slot.
  * An empty record remembers a ped who attached unarmed. */
 beforeAttachment?:{weapon?:ScriptPed['weapon']};
 /** Body state waiting for the latest seat or foot model to arrive. */
 carried?:unknown;
 cancelHeldVoice?:()=>void;
 cancelHeldScan?:()=>void;
}
/** ePedType, of which only these two are female. */
const PED_TYPE_CIVMALE=4,PED_TYPE_CIVFEMALE=5,PED_TYPE_PROSTITUTE=22;
/** CPed's starting health, which SET_CHAR_HEALTH raises the maximum along with. */
const DEFAULT_PED_HEALTH=100;
export class ScmPedPool<Ped>{
 private readonly pool:ScmEntityPool<Ped>;
 private readonly said=new Map<number,ScriptPed>();
 private readonly borrowed=new Set<number>();
 private readonly retiredBodies=new WeakMap<object,number>();
 private readonly mountedSources=new WeakMap<object,object>();
 constructor(private readonly host:ScmPedPoolHost<Ped>,first=1){this.pool=new ScmEntityPool(host,first);}
 private register(handle:number,said:ScriptPed){
  this.said.set(handle,said);
  if(this.host.assignVoice)this.pool.apply(handle,ped=>this.host.assignVoice!(ped,said));
 }
 get count(){return this.pool.count;}
 /** The handles the script holds, in the order it was given them. */
 get handles(){return this.pool.handles;}
 /** CREATE_CHAR and its random forms: the handle comes back at once and the ped follows. */
 create(pedType:number,model:number|string,position:{x:number;y:number;z:number},area=this.host.currentArea?.()??0){
  requireAsset([position.x,position.y,position.z].every(Number.isFinite),'Invalid script ped placement.');
  // CREATE_CHAR in a shop (e.g. JFUD) relies on the current interior. Snapshot
  // it now, before model streaming or a later SET_AREA_VISIBLE changes it.
  const handle=this.pool.create(()=>this.host.spawn(pedType,model,{...position}));
  this.register(handle,{pedType,model,position:{...position},heading:0,health:DEFAULT_PED_HEALTH,maxHealth:DEFAULT_PED_HEALTH,dead:false});
  if(area!==0)this.setArea(handle,area);
  return handle;
 }
 /** A mounted shooter can hit someone before a script first names them.
  * Keep the alias on the walker so damage records do not keep a discarded
  * world body alive. Adoption gives the old source the same script handle. */
 dismountedShooter(source:object,walker:Ped){
  if(!walker||typeof walker!=='object'||source===walker)return;
  this.mountedSources.set(walker,source);
  const handle=this.handleOf(walker);
  if(handle!==undefined)this.retiredBodies.set(source,handle);
 }
 private adoptBody(ped:Ped){
  const handle=this.pool.adopt(ped);
  const source=ped&&typeof ped==='object'&&this.mountedSources.get(ped);
  if(source)this.retiredBodies.set(source,handle);
  return handle;
 }
 /** A street ped a script took for its own (GET_RANDOM_CHAR_IN_ZONE: the pool hands out a reference to a ped that
  * already exists, and the ped becomes PED_MISSION). */
 adopt(ped:Ped,pedType:number,model:number|string|undefined,position:{x:number;y:number;z:number},heading:number,health=DEFAULT_PED_HEALTH){
  // CPools::GetPedRef: one reference per ped, so a ped the script already holds (a brain's ped picked again, as a
  // BIKDRUG dealer picks himself as his own buyer) keeps the handle it has.
  const known=this.pool.handleOf(ped);
  if(known!==undefined&&this.pool.exists(known)){
   // An explicit mission pickup of a previously referenced street ped takes ownership in place.
   const said=this.word(known);
   // A borrowed driver can now be a walker picked by GET_RANDOM_CHAR_IN_SPHERE.
   // GET_DRIVER_OF_CAR itself returns the existing handle without adopting it.
   if(!said.ride)this.borrowed.delete(known);
   if(said.populationOwned&&!this.borrowed.has(known)){
    if(!said.ride)said.streetReference=false;
    said.populationOwned=false;
   }
   return known;
  }
  const handle=this.adoptBody(ped);
  this.register(handle,{pedType,model,position:{...position},heading,health,maxHealth:Math.max(health,DEFAULT_PED_HEALTH),dead:false});
  return handle;
 }
 private availablePassengerSeat(ride:PopulationPassengerRide,handle?:number){
  if(!Number.isInteger(ride.seat)||ride.seat<0)return false;
  const occupant=this.occupantOf(ride.vehicle,ride.seat);
  return occupant===undefined||occupant===handle;
 }
 /** The population already owns this actor's state and speech, including when first looked up in a seat. */
 adoptPopulationReference(ped:Ped,pedType:number,model:number|string|undefined,position:{x:number;y:number;z:number},heading:number,health=DEFAULT_PED_HEALTH,ride?:PopulationPassengerRide){
  if(ped===undefined)return -1;
  const known=this.pool.handleOf(ped);
  if(known!==undefined){
   const said=this.said.get(known);
   if(!said?.streetReference||!this.pool.exists(known))return -1;
   if(!ride)return known;
   if(said.ride&&(said.ride.vehicle!==ride.vehicle||said.ride.seat!==ride.seat))return -1;
   return this.rebindPopulationReference(known,ped,ped,ride)?known:-1;
  }
  if(ride&&!this.availablePassengerSeat(ride))return -1;
  const handle=this.adoptBody(ped);
  const said:ScriptPed={pedType,model,position:{...position},heading,health,maxHealth:Math.max(health,DEFAULT_PED_HEALTH),dead:false,populationOwned:true,streetReference:true};
  this.said.set(handle,said);
  this.setRide(handle,said,ride&&{...ride});
  return handle;
 }
 /** Car entry already transferred the actor. Only move the script reference and its seat bookkeeping. */
 rebindPopulationReference(handle:number,from:Ped,to:Ped,ride?:PopulationPassengerRide){
  const said=this.said.get(handle);
  if(!said?.populationOwned||this.borrowed.has(handle)||said.cancelHeldVoice||said.cancelHeldScan||said.ride?.offset||said.ride?.seat==='driver')return false;
  // A former mission ped released on foot can subsequently board as a street recruit.
  if(!said.streetReference&&(!ride||said.ride))return false;
  if(ride&&!this.availablePassengerSeat(ride,handle))return false;
  if(!this.pool.rebind(handle,from,to))return false;
  said.streetReference=true;
  if(from!==to&&from&&typeof from==='object')this.retiredBodies.set(from,handle);
  this.setRide(handle,said,ride&&{...ride});
  return true;
 }
 /** A disposed seat may report its departure after the same ped has already returned on foot. */
 forgetPopulationReference(handle:number,expected:Ped){
  if(!this.said.get(handle)?.streetReference||expected===undefined||this.pool.entity(handle)!==expected)return false;
  return this.forgetReference(handle);
 }
 /** A seat lookup names an existing occupant without taking over population ownership. */
 borrowDriver(ped:Ped,pedType:number,model:number|string,vehicle:number){
  return this.borrowOccupant(ped,pedType,model,vehicle,'driver');
 }
 borrowPassenger(ped:Ped,pedType:number,model:number|string,vehicle:number,seat:number){
  if(!this.availablePassengerSeat({vehicle,seat},this.handleOf(ped)))return;
  return this.borrowOccupant(ped,pedType,model,vehicle,seat);
 }
 private borrowOccupant(ped:Ped,pedType:number,model:number|string,vehicle:number,seat:number|'driver'){
  const known=this.pool.handleOf(ped);
  if(known!==undefined&&this.pool.exists(known))return known;
  for(const handle of this.borrowed){
   if(this.pool.exists(handle))continue;
   this.pool.forget(handle);this.said.delete(handle);this.borrowed.delete(handle);
  }
  const handle=this.adopt(ped,pedType,model,this.host.positionOf(ped),this.host.headingOf(ped),this.host.healthOf(ped));
  this.word(handle).ride={vehicle,seat};
  this.borrowed.add(handle);
  return handle;
 }
 /** SetCharCreatedBy changes ownership without reseating an existing occupant or replacing the driver AI. */
 claimSeated(handle:number,vehicle:number,seat:number|'driver',populationExit=false){
  const said=this.word(handle);
  // A sphere search may be the first reference to a traffic driver or crew member.
  if(populationExit)this.borrowed.add(handle);
  if(said.ride?.vehicle!==vehicle||said.ride.seat!==seat)said.ride={vehicle,seat};
  said.populationOwned=false;said.claimedSeat=true;
 }
 claimedSeat(handle:number){
  const said=this.said.get(handle);
  if(said?.claimedSeat&&said.ride&&!said.ride.offset)return {seat:said.ride.seat,keepTask:!!said.keepTask};
 }
 /** A population occupant's exit builds a new body. Keep the script reference through the native reaction. */
 leavePopulationSeat(handle:number,at:{x:number;y:number;z:number},spawn:()=>Promise<Ped|undefined>){
  const said=this.said.get(handle);
  if(!this.borrowed.has(handle)||!said)return false;
  said.ride=undefined;said.position={...at};
  this.rebuild(handle,said,spawn,undefined,{restoreVitals:false});
  return true;
 }
 /** A population occupant has left the seat while the exit animation still owns his body. */
 beginPopulationExit(handle:number){
  const said=this.said.get(handle);
  if(said&&this.borrowed.has(handle))said.ride=undefined;
 }
 /** WorldPedestrians removes the walker itself after the boarding callback.
  * Rebuilding here would delete it twice while iterating the crowd. */
 rebindTrainBoarder(handle:number,from:Ped,to:Ped,vehicle:number,seat:number|'driver'):boolean{
  const said=this.said.get(handle);
  if(!said||said.ride||said.cancelHeldVoice||said.cancelHeldScan||this.isMissionRider(handle)||
   !this.pool.exists(handle)||from===to||seat!=='driver'&&seat!==0||this.seatTaken(vehicle,seat))return false;
  if(!this.pool.rebind(handle,from,to))return false;
  if(from&&typeof from==='object')this.retiredBodies.set(from,handle);
  // Coach occupants stay population-owned and can use leavePopulationSeat.
  this.borrowed.add(handle);
  said.ride={vehicle,seat};
  return true;
 }
 /** An existing street officer at the door becomes a population occupant with the same script handle. */
 beginPopulationEntry(handle:number,occupant:Ped){
  const said=this.said.get(handle);if(!said)return;
  this.borrowed.add(handle);
  this.rebuild(handle,said,()=>Promise.resolve(occupant),undefined,{restoreVitals:false});
 }
 /** The entry animation finishes and the vehicle's seat takes this occupant. */
 seatPopulationPed(handle:number,vehicle:number,seat:number|'driver'){
  const said=this.said.get(handle);
  if(said&&this.borrowed.has(handle))said.ride={vehicle,seat};
 }
 private storedArea(handle:number){
  const said=this.word(handle);
  return this.pool.read(handle,ped=>this.host.areaOf?.(ped)??said.area,()=>said.area);
 }
 areaOf(handle:number){return this.storedArea(handle)??0;}
 setArea(handle:number,area:number){
  this.word(handle).area=area;
  this.pool.apply(handle,ped=>this.host.setArea?.(ped,area));
 }
 entryExitOf(handle:number){return this.word(handle).door;}
 setEntryExit(handle:number,door:EntryExit|undefined,area:number){
  this.word(handle).door=door;
  this.setArea(handle,area);
 }
 /** The model the script made the ped with, or the one an adopted ped has. */
 modelOf(handle:number){return this.word(handle).model;}
 /** CREATE_CHAR_INSIDE_CAR and its random forms: a handle for a ped that starts in a seat. */
 createInCar(pedType:number,model:number|string,vehicle:number,seat:number|'driver'){
  const handle=this.pool.create(()=>this.host.spawnInCar(pedType,model,vehicle,seat));
  const said:ScriptPed={pedType,model,position:{x:0,y:0,z:0},heading:0,health:DEFAULT_PED_HEALTH,maxHealth:DEFAULT_PED_HEALTH,dead:false};
  this.register(handle,said);this.setRide(handle,said,{vehicle,seat});
  return handle;
 }
 /** A ped the game makes attached to a car (CCarGenerator's hot-dog vendor, CPed::AttachPedToEntity): a handle for one
  * that starts on the car at the offset. */
 createOnCar(pedType:number,model:number|string,vehicle:number,offset:{x:number;y:number;z:number},turret?:number){
  const handle=this.pool.create(()=>this.host.spawnOnCar(pedType,model,vehicle,{...offset},turret));
  this.register(handle,{pedType,model,position:{x:0,y:0,z:0},heading:0,health:DEFAULT_PED_HEALTH,
   maxHealth:DEFAULT_PED_HEALTH,dead:false,ride:{vehicle,seat:0,offset:{...offset}}});
  return handle;
 }
 /** CREATE_RANDOM_CHAR_AS_DRIVER and AS_PASSENGER: the game picks the occupation. */
 createRandomInCar(vehicle:number,seat:number|'driver'){
  const handle=this.pool.create(()=>this.host.spawnRandomInCar(vehicle,seat));
  const said:ScriptPed={pedType:PED_TYPE_CIVMALE,position:{x:0,y:0,z:0},heading:0,health:DEFAULT_PED_HEALTH,maxHealth:DEFAULT_PED_HEALTH,dead:false};
  this.register(handle,said);this.setRide(handle,said,{vehicle,seat});
  return handle;
 }
 private setRide(handle:number,said:ScriptPed,ride:ScriptPed['ride']){
  const previous=said.ride?.seat==='driver'&&!said.ride.displaced?said.ride.vehicle:undefined;
  said.ride=ride;
  if(!this.host.scriptDriverChanged)return;
  const current=ride?.seat==='driver'?ride.vehicle:undefined;
  if(previous!==undefined&&previous!==current&&!this.seatTaken(previous,'driver'))this.host.scriptDriverChanged(previous,false);
  if(current===undefined)return;
  this.host.scriptDriverChanged(current,true);
  if(!this.pool.settled(handle))void this.pool.whenSettled(handle).then(ped=>{
   if(ped===undefined&&this.said.get(handle)===said&&said.ride===ride)this.setRide(handle,said,undefined);
  });
 }
 /** TASK_WARP_CHAR_INTO_CAR: the ped stops walking and rides, keeping the handle the script already holds. */
 warpIntoCar(handle:number,vehicle:number,seat:number|'driver'){
  const said=this.said.get(handle);if(!said)return;
  this.rebuild(handle,said,()=>this.host.spawnInCar(said.pedType,said.model??PED_TYPE_CIVMALE,vehicle,seat));
  this.setRide(handle,said,{vehicle,seat});
 }
 /** The shuffle changes the seat on the same ped and vehicle. */
 reseat(handle:number,seat:number|'driver'){
  const said=this.said.get(handle),ride=said?.ride,ped=this.pool.entity(handle);
  if(!said||!ride||ride.offset||ped===undefined)return;
  const moved=this.host.reseat?.(ped,seat);
  if(moved===true)this.setRide(handle,said,{vehicle:ride.vehicle,seat});
  else if(moved===undefined)this.warpIntoCar(handle,ride.vehicle,seat);
 }
 /** ATTACH_PED_TO_CAR: the ped leaves the ground and rides on the car at the offset the script names. */
 attachToCar(handle:number,vehicle:number,offset:{x:number;y:number;z:number},turret?:number,weapon?:number,angleLimit?:number,
  pending?:{position:{x:number;y:number;z:number};heading:number}){
  const said=this.said.get(handle);if(!said)return;
  requireAsset([offset.x,offset.y,offset.z].every(Number.isFinite),'Invalid script ped attachment.');
  const heading=this.headingOf(handle);
  // Native placement precedes the next opcode. Until the rider streams in
  // a coordinate read or DETACH must see that origin, even within this tick.
  said.heading=pending?.heading??heading;
  if(pending)said.position={...pending.position};
  this.setRide(handle,said,{vehicle,seat:0,offset:{...offset}});
  this.rebuild(handle,said,()=>this.host.spawnOnCar(said.pedType,said.model??PED_TYPE_CIVMALE,vehicle,{...offset},turret,angleLimit,heading),undefined,{attachmentWeapon:weapon});
 }
 /** An object carries a walking model. A direct switch from a vehicle needs
  * that model back, but the original weapon stays saved until DETACH. */
 attachToObject(handle:number,origin:{x:number;y:number;z:number},headingDegrees:number,weapon:number,after:(ped:Ped)=>void){
  const said=this.said.get(handle);
  if(!said||said.ride&&!said.ride.offset)return false;
  requireAsset([origin.x,origin.y,origin.z,headingDegrees].every(Number.isFinite),'Invalid script ped attachment.');
  const feet={...origin,z:origin.z-PED_ORIGIN_HEIGHT};
  if(said.ride){
   const rider=this.pool.entity(handle);
   this.setRide(handle,said,undefined);
   said.position={...origin};said.heading=headingDegrees;
   this.rebuild(handle,said,()=>this.host.spawn(said.pedType,said.model??PED_TYPE_CIVMALE,feet,rider),
    ped=>{this.host.setHeading(ped,said.heading);after(ped);},{attachmentWeapon:weapon});
  }else{
   this.setPosition(handle,feet,PED_ORIGIN_HEIGHT);
   this.setHeading(handle,headingDegrees);
   this.changeObjectWeapon(handle,said,weapon);
   this.pool.apply(handle,after);
  }
  return true;
 }
 detachFromObject(handle:number,after:(ped:Ped)=>void){
  const said=this.said.get(handle);if(!said||said.ride)return;
  if(said.beforeAttachment)this.changeObjectWeapon(handle,said);
  this.pool.apply(handle,after);
 }
 private changeObjectWeapon(handle:number,said:ScriptPed,type?:number){
  const held=this.host.weaponOf&&!said.weapon?.holstered?this.pool.read(handle,this.host.weaponOf,()=>said.weapon):said.weapon;
  const selected=this.attachmentWeapon(handle,held,type,said.dead);
  this.pool.apply(handle,ped=>{
   if(selected)this.host.giveWeapon?.(ped,selected.type,selected.ammo,selected);
   else if(held)this.host.clearWeapon?.(ped,held.type);
  });
 }
 /** DETACH_PED_FROM_CAR: the ped is back on the ground where the car had it, and walks again. */
 detachFromCar(handle:number,at:{x:number;y:number;z:number},then?:(ped:Ped)=>void,occupantModel?:number|string,originHeight=0){
  const said=this.said.get(handle);if(!said||!said.ride)return;
  const leaving=this.pool.entity(handle);
  said.model??=occupantModel;
  this.setRide(handle,said,undefined);
  // As in setPosition, coordinate queries read the origin while the host places the feet.
  const feet={...at};
  said.position={...feet,z:feet.z+originHeight};
  this.rebuild(handle,said,()=>this.host.spawn(said.pedType,said.model??PED_TYPE_CIVMALE,feet,leaving),then);
 }
 /** Like armour, the rider setting belongs to the handle through a seat change. */
 setBikeKnockOffMode(handle:number,mode:BikeKnockOffMode){this.word(handle).bikeKnockOffMode=mode;}
 bikeKnockOffMode(handle:number){return this.word(handle).bikeKnockOffMode??0;}
 isMissionRider(handle:number){
  const said=this.word(handle);
  return !said.populationOwned&&(!this.borrowed.has(handle)||!!said.claimedSeat);
 }
 /** The car a ped rides in, or nothing while it is on foot. */
 rideOf(handle:number){return this.said.get(handle)?.ride;}
 /** Replacing m_pDriver leaves an active exit holding its original ride
  * until SetPedOut. It can no longer release the replacement's slot. */
 displaceExitingDriver(handle:number){
  const ride=this.rideOf(handle);
  if(ride?.seat==='driver'&&!ride.displaced){
   ride.displaced=true;
   this.host.scriptDriverChanged?.(ride.vehicle,false);
  }
 }
 /** A dead occupant retains the vehicle slot until SetPedOut runs. */
 seatTaken(vehicle:number,seat:number|'driver'){
  return this.occupantOf(vehicle,seat)!==undefined;
 }
 /** CVehicle::m_pDriver among the script's peds. */
 driverOf(vehicle:number){return this.occupantOf(vehicle,'driver');}
 /** The installed driver or passenger, including a body that died in the seat. */
 occupantOf(vehicle:number,seat:number|'driver'){
  if(seat!=='driver'&&seat<0)return undefined;
  for(const [handle,said] of this.said)if(said.ride&&!said.ride.offset&&!said.ride.displaced&&said.ride.vehicle===vehicle&&said.ride.seat===seat&&this.pool.exists(handle))return handle;
  return undefined;
 }
 /** Vehicle cleanup also needs the driver and riders without assigned seats. */
 ridersOf(vehicle:number){
  const riders:number[]=[];
  for(const [handle,said] of this.said)if(said.ride&&!said.ride.offset&&said.ride.vehicle===vehicle&&this.pool.exists(handle)&&!said.dead)riders.push(handle);
  return riders;
 }
 /** Only a ped installed in a vehicle slot witnesses or joins a group exit. */
 occupantsOf(vehicle:number){
  return this.ridersOf(vehicle).filter(handle=>{
   const ride=this.rideOf(handle);
   return ride?.seat!==-1&&!ride?.displaced;
  });
 }
 /** CVehicle::CanBeDeleted checks mission ownership even after the car itself is released.
  * A street driver borrowed by GET_DRIVER_OF_CAR and a released ped can still have valid handles. */
 protectedOccupant(vehicle:number,keepPassenger?:(handle:number)=>boolean){
  for(const [handle,said] of this.said){
   const seat=said.ride;
   if(!seat||seat.offset||seat.seat===-1||seat.vehicle!==vehicle||!this.pool.exists(handle))continue;
   if(this.isMissionRider(handle))return true;
   if(seat.seat!=='driver'&&keepPassenger?.(handle))return true;
  }
  return false;
 }
 /** The number of installed passenger pointers. */
 passengersOf(vehicle:number){
  let count=0;
  for(const [handle,said] of this.said){
   const ride=said.ride;
   if(ride&&!ride.offset&&ride.vehicle===vehicle&&ride.seat!=='driver'&&ride.seat>=0&&this.pool.exists(handle))count++;
  }
  return count;
 }
 /** CPed::m_fArmour of a script ped: 0 until a script gives it some. */
 armourOf(handle:number){const said=this.word(handle);return this.pool.read(handle,ped=>this.host.armourOf?.(ped)??said.armour??0,()=>said.armour??0);}
 setArmour(handle:number,armour:number){this.word(handle).armour=armour;this.pool.apply(handle,ped=>this.host.setArmour?.(ped,armour));}
 private word(handle:number){const said=this.said.get(handle);requireAsset(said,'Script ped handle names nothing.');return said!;}
 exists(handle:number){return this.pool.exists(handle);}
 /** The browser's own ped, once it has built one. */
 entity(handle:number){return this.pool.entity(handle);}
 /** The handle that names that entity, or nothing when no handle does. */
 handleOf(entity:unknown){return this.pool.handleOf(entity as never);}
 /** Reclaim a missing body without calling back into an already disposed pedestrian. */
 forgetIfGone(handle:number){
  if(this.pool.exists(handle))return false;
  return this.forgetReference(handle);
 }
 private forgetReference(handle:number){
  const said=this.said.get(handle);if(said)this.setRide(handle,said,undefined);
  this.pool.forget(handle);this.said.delete(handle);this.borrowed.delete(handle);return true;
 }
 /** A recorded attacker remains the same ped while its browser body is replaced. */
 damageSourceHandle(entity:unknown){
  if(!entity||typeof entity!=='object')return undefined;
  const handle=this.handleOf(entity)??this.retiredBodies.get(entity);
  return handle!==undefined&&this.exists(handle)?handle:undefined;
 }
 /** Whether the making has finished, whether or not it produced anything. */
 settledFor(handle:number){return this.pool.settled(handle);}
 whenSettled(handle:number){return this.pool.whenSettled(handle);}
 /** GET_CHAR_PED_TYPE: the ePedType the script asked the ped to be, which is m_nPedType. */
 typeOf(handle:number){return this.word(handle).pedType;}
 /** IS_CHAR_MALE: !IsPedTypeFemale, which is every ePedType but PED_TYPE_CIVFEMALE and PED_TYPE_PROSTITUTE. */
 isMale(handle:number){const type=this.typeOf(handle);return type!==PED_TYPE_CIVFEMALE&&type!==PED_TYPE_PROSTITUTE;}
 /** CPed::IsStateDeadForScript. A handle that names no ped counts as dead. */
 isDead(handle:number){
  const said=this.said.get(handle);
  if(!said||!this.pool.exists(handle))return true;
  return this.pool.read(handle,ped=>this.host.healthOf(ped)<=0,()=>said.dead||said.health<=0);
 }
 /** GET_CHAR_COORDINATES: where the ped is once it exists, and what the script last set until then. */
 positionOf(handle:number){const said=this.word(handle);return this.pool.read(handle,ped=>this.host.positionOf(ped),()=>({...said.position}));}
 headingOf(handle:number){const said=this.word(handle);return this.pool.read(handle,ped=>this.host.headingOf(ped),()=>said.heading);}
 healthOf(handle:number){const said=this.word(handle);return this.pool.read(handle,ped=>this.host.healthOf(ped),()=>said.dead?0:said.health);}
 /** A warp can supply its own placement while sharing validation and the pending origin. */
 setPosition(handle:number,position:ScriptPedPlacement,originHeight=0,place?:ScmPedPoolHost<Ped>['place']){
  const said=this.said.get(handle);if(!said)return;
  requireAsset([position.x,position.y,position.z].every(Number.isFinite),'Invalid script ped position.');
  // A coordinate query during loading returns the ped origin, while the scene host places its feet.
  const feet={...position};
  said.position={x:feet.x,y:feet.y,z:feet.z+originHeight};
  this.pool.apply(handle,ped=>{if(place)place(ped,feet);else this.host.place(ped,feet);});
 }
 setHeading(handle:number,degrees:number){
  const said=this.said.get(handle);if(!said)return;
  requireAsset(Number.isFinite(degrees),'Invalid script ped heading.');
  said.heading=degrees;
  this.pool.apply(handle,ped=>{this.host.setHeading(ped,said.heading);});
 }
 /** SET_HEADING_LIMIT_FOR_ATTACHED_CHAR can follow ATTACH in the same script tick. */
 setAttachedHeadingLimit(handle:number,side:number,limit:number){
  if(this.rideOf(handle)?.offset)this.pool.apply(handle,ped=>this.host.setAttachedHeadingLimit?.(ped,side,limit));
 }
 /** SET_CHAR_MAX_HEALTH: m_fMaxHealth, which the health command reads before it raises its own. */
 setMaxHealth(handle:number,health:number){const said=this.said.get(handle);if(said)said.maxHealth=health;}
 maxHealthOf(handle:number){return this.word(handle).maxHealth;}
 /** SET_CHAR_HEALTH: no health kills the ped rather than setting the field, and a ped still carrying the
  * default maximum of a hundred takes the new health as its maximum along with it. */
 setHealth(handle:number,health:number){
  const said=this.said.get(handle);if(!said)return;
  if(health<=0){this.kill(handle);return;}
  said.health=health;said.dead=false;
  if(said.maxHealth===DEFAULT_PED_HEALTH)said.maxHealth=health;
  this.pool.apply(handle,ped=>{this.host.setHealth(ped,health);});
 }
 /** A submerged vehicle drains health directly and starts the drowning death task on a lethal tick. */
 drownInVehicle(handle:number,amount:number){
  const said=this.said.get(handle);if(!said||!(amount>0))return;
  const health=this.healthOf(handle)-amount;
  if(health<=0){this.kill(handle,true);return;}
  said.health=health;
  this.pool.apply(handle,ped=>{this.host.setHealth(ped,health);});
 }
 kill(handle:number,drowning?:boolean){
  const said=this.said.get(handle);if(!said)return;
  said.dead=true;said.health=0;
  this.pool.apply(handle,ped=>{this.host.kill(ped,drowning);});
 }
 /** The ped's body built again (into a car, onto one, or out on foot), with the health it has now and what the
  * script set on it. */
 private rebuild(handle:number,said:ScriptPed,spawn:()=>Promise<Ped|undefined>,then?:(ped:Ped)=>void,
  {restoreVitals=true,attachmentWeapon}:{restoreVitals?:boolean;attachmentWeapon?:number}={}){
  // The script now controls this body swap, including any held voice and restored state.
  said.streetReference=false;
  const previous=this.pool.entity(handle);
  if(previous&&typeof previous==='object')this.retiredBodies.set(previous,handle);
  if(previous!==undefined)said.carried=this.host.carried?.(previous);
  const health=this.pool.read(handle,ped=>this.host.healthOf(ped),()=>said.health);
  said.health=health;
  said.dead=health<=0;
  said.armour=this.armourOf(handle);
  said.area=this.storedArea(handle);
  if(this.host.weaponOf&&!said.weapon?.holstered){
   const held=this.pool.read(handle,this.host.weaponOf,()=>said.weapon);
   said.weapon=held&&savedWeapon(held);
  }
  if(attachmentWeapon!==undefined||said.beforeAttachment)this.attachmentWeapon(handle,said.weapon,attachmentWeapon,said.dead);
  if(previous!==undefined){
   said.cancelHeldVoice=this.host.holdVoice?.(previous,said);
   said.cancelHeldScan=this.host.holdScan?.(previous);
  }
  this.pool.replace(handle,spawn);
  if(said.cancelHeldVoice||said.cancelHeldScan)void this.pool.whenSettled(handle).then(ped=>{
   // A superseded spawn can finish after a second swap. Only the
   // current replacement may cancel a transfer.
   if(ped===undefined&&!this.pool.exists(handle))this.cancelHeldTransfers(said);
  });
  this.pool.apply(handle,ped=>{
   this.host.assignVoice?.(ped,said);
   said.cancelHeldVoice=undefined;
   if(said.area!==undefined)this.host.setArea?.(ped,said.area);
   if(said.carried!==undefined){this.host.carry?.(ped,said.carried);said.carried=undefined;}
   said.cancelHeldScan=undefined;
   if(restoreVitals){
    this.host.setHealth(ped,said.dead?0:said.health);
    if(said.armour!==undefined)this.host.setArmour?.(ped,said.armour);
   }
   if(said.accuracy!==undefined)this.host.setAccuracy(ped,said.accuracy);
   if(said.shootingRate!==undefined)this.host.setShootingRate?.(ped,said.shootingRate);
   if(said.invulnerable!==undefined)this.host.setInvulnerable(ped,said.invulnerable);
   if(said.proofs)this.host.setProofs(ped,said.proofs);
   if(said.animGroup)this.host.setAnimGroup?.(ped,said.animGroup);
   if(said.weapon&&!said.weapon.holstered)this.host.giveWeapon?.(ped,said.weapon.type,said.weapon.ammo,said.weapon);
   if(said.populationOwned)this.host.release(ped,true);
   then?.(ped);
  });
 }
 private cancelHeldTransfers(said:ScriptPed){
  const voice=said.cancelHeldVoice,scan=said.cancelHeldScan;
  said.cancelHeldVoice=undefined;said.cancelHeldScan=undefined;
  voice?.();
  scan?.();
 }
 private slotForWeapon(type:number){return this.host.weaponSlot?.(type)??-type-1;}
 stowWeapon(handle:number,weapon:ScriptPedWeapon){
  const said=this.said.get(handle);if(!said)return;
  (said.stowed??=new Map()).set(this.slotForWeapon(weapon.type),savedWeapon(weapon));
 }
 stowedInSlot(handle:number,slot:number){return this.said.get(handle)?.stowed?.get(slot);}
 stowedWeaponsOf(ped:Ped){
  const handle=this.handleOf(ped);
  return handle===undefined?undefined:this.said.get(handle)?.stowed?.values();
 }
 stowedForType(handle:number,type:number){return this.stowedInSlot(handle,this.slotForWeapon(type));}
 /** Record a successful shot using the body's remaining rounds. Android
  * CWeapon::Fire 0x6fa188–1dc grants a detonator before spending each charge,
  * so even infinite ammo at one remaining charge selects the detonator. */
 afterWeaponFire(ped:Ped,held:ScriptPedWeapon,beforeAmmo:number):ScriptPedWeapon|undefined{
  const handle=this.handleOf(ped);if(handle===undefined)return;
  if(held.type===WEAPON.satchel){
   const old=this.stowedForType(handle,WEAPON.detonator);
   const detonator={type:WEAPON.detonator,ammo:Math.min(99999,(old?.ammo??0)+1),rounds:1,reload:0};
   if(beforeAmmo<=1){
    this.stowWeapon(handle,held);
    this.setWeapon(handle,detonator.type,detonator.ammo,false,detonator);
    return detonator;
   }
   this.stowWeapon(handle,detonator);
  }
  this.setWeapon(handle,held.type,held.ammo,false,held);
 }
 /** ArrestPed 0x69017c. DoWeHaveWeaponAvailable tests the exact
  * shotgun type. SetCurrentWeapon(22) instead resolves the handgun
  * slot. TaskPolice.cpp:358–372 gives ten rounds only when the arrest
  * starts against a boat and neither exact weapon is available. */
 selectArrestWeapon(ped:Ped,held?:ScriptPedWeapon,initialBoat=false){
  const handle=this.handleOf(ped);if(handle===undefined)return;
  const shotgun=this.stowedForType(handle,WEAPON.shotgun);
  const next=shotgun?.type===WEAPON.shotgun?shotgun:this.stowedForType(handle,WEAPON.pistol);
  if(initialBoat&&next?.type!==WEAPON.shotgun&&next?.type!==WEAPON.pistol){
   const ammo=this.grantWeapon(handle,held,WEAPON.pistol,10);
   return {type:WEAPON.pistol,ammo};
  }
  if(!next)return;
  if(held)this.stowWeapon(handle,held);
  this.setWeapon(handle,next.type,next.ammo,false,next);
  return next;
 }
 /** KillPedOnFoot::ControlSubTask 0x61af98–b0, 0x61b0bc–31c. Check the
  * active non-melee weapon's total, then scan all thirteen slots in order.
  * An empty weapon stays in its slot and can be replenished by the script. */
 depletedWeapon(ped:Ped,held:ScriptPedWeapon):ScriptPedWeapon|undefined{
  if(held.ammo!==0)return;
  const handle=this.handleOf(ped);if(handle===undefined)return;
  this.stowWeapon(handle,held);
  for(let slot=0;slot<=12;slot++){
   const next=this.stowedInSlot(handle,slot);
   if(!next||next.ammo<=0)continue;
   // An explicit unarmed grant has a slot total even though clearing the
   // held model leaves no weapon on the actor to answer SCM queries.
   if(next.type===WEAPON.unarmed)this.setWeapon(handle,held.type,0,true,held);
   else this.setWeapon(handle,next.type,next.ammo,false,next);
   return next;
  }
  this.setWeapon(handle,held.type,0,true,held);
  return {type:WEAPON.unarmed,ammo:0};
 }
 /** CPed::GiveWeapon (Android 0x587380, 0x587398, 0x587448). Both SCM and
  * attachments grant into the same inventory, including inactive slots. */
 grantWeapon(handle:number,held:ScriptPed['weapon'],type:number,ammo:number){
  if(held&&!held.holstered)this.stowWeapon(handle,held);
  const old=this.stowedForType(handle,type),slot=this.slotForWeapon(type);
  if(slot===10&&old?.type===type)ammo=old.ammo;
  else if(old&&(old.type===type||slot>=3&&slot<=5))ammo+=old.ammo;
  ammo=Math.max(0,Math.min(99999,ammo));
  this.setWeapon(handle,type,ammo);
  return ammo;
 }
 /** AttachPedToEntity saves the first selection only (Android 0x590d30)
  * and gives the NPC 30,000 rounds on each attachment (0x590e48).
  * Vehicles rebuild the body, objects keep it and apply the returned selection. */
 attachmentWeapon(handle:number,held:ScriptPed['weapon'],type?:number,dead=false){
  const said=this.said.get(handle);if(!said)return;
  if(type!==undefined){
   said.beforeAttachment??={weapon:held&&{type:held.type,ammo:held.ammo,...(held.holstered?{holstered:true}:{})}};
   const ammo=this.grantWeapon(handle,held,type,30000);
   if(type===0){
    this.stowWeapon(handle,{type,ammo});
    said.weapon=undefined;
   }
  }else if(said.beforeAttachment){
   const original=said.beforeAttachment.weapon;
   said.beforeAttachment=undefined;
   // DettachPedFromEntity (0x5912c4) zeros the current clip and total.
   // The saved type locates the old slot even if its occupant has changed.
   if(dead)return held;
   const current=held&&!held.holstered?held:this.stowedForType(handle,0);
   if(current)this.stowWeapon(handle,{type:current.type,ammo:0,rounds:0,reload:0});
   said.weapon=undefined;
   if(original){
    const selected=this.stowedForType(handle,original.type);
    if(selected){
     if(original.holstered)said.weapon={...selected,holstered:true};
     else this.setWeapon(handle,selected.type,original.ammo,false,{...selected,ammo:original.ammo});
    }
   }
  }
  return said.weapon?.holstered?undefined:said.weapon;
 }
 setWeapon(handle:number,weaponType:number,ammo:number,holstered=false,clip?:ScriptPedWeapon){
  const said=this.said.get(handle);
  if(!said)return;
  const weapon=clip?savedWeapon(clip):{type:weaponType,ammo};
  const slot=this.slotForWeapon(weaponType);
  if(holstered){
   said.weapon={...weapon,holstered};
   (said.stowed??=new Map()).set(slot,said.weapon);
  }else{
   said.stowed?.delete(slot);
   said.weapon=weapon;
  }
 }
 /** The weapon the script last gave the ped, which it holds in a car as out of it. */
 weaponOf(handle:number){return this.said.get(handle)?.weapon;}
 /** REMOVE_WEAPON_FROM_CHAR (that weapon only) and REMOVE_ALL_CHAR_WEAPONS (none given). */
 clearWeapon(handle:number,weaponType?:number){
  const said=this.said.get(handle);if(!said)return;
  if(weaponType===undefined){said.weapon=undefined;said.stowed=undefined;return;}
  if(said.weapon?.type===weaponType)said.weapon=undefined;
  const slot=this.slotForWeapon(weaponType);
  if(said.stowed?.get(slot)?.type===weaponType)said.stowed.delete(slot);
 }
 setAccuracy(handle:number,accuracy:number){const said=this.said.get(handle);if(said)said.accuracy=accuracy;this.pool.apply(handle,ped=>{this.host.setAccuracy(ped,accuracy);});}
 /** SET_CHAR_SHOOT_RATE: the rate is a byte (m_nWeaponShootingRate is a uint8). */
 setShootingRate(handle:number,rate:number){const said=this.said.get(handle);if(said)said.shootingRate=rate&0xff;this.pool.apply(handle,ped=>{this.host.setShootingRate?.(ped,rate&0xff);});}
 setInvulnerable(handle:number,enabled:boolean){const said=this.said.get(handle);if(said)said.invulnerable=enabled;this.pool.apply(handle,ped=>{this.host.setInvulnerable(ped,enabled);});}
 /** SET_CHAR_KEEP_TASK: whether the ped keeps its task when the script lets it go. */
 setKeepTask(handle:number,keep:boolean){const said=this.said.get(handle);if(said)said.keepTask=keep;}
 /** SET_ANIM_GROUP_FOR_CHAR, now or once the ped is built. */
 setAnimGroup(handle:number,group:string){
  const said=this.said.get(handle);if(said)said.animGroup=group;
  this.pool.apply(handle,ped=>{this.host.setAnimGroup?.(ped,group);});
 }
 setProofs(handle:number,proofs:ScmPedProofs){const said=this.said.get(handle);if(said)said.proofs={...proofs};this.pool.apply(handle,ped=>{this.host.setProofs(ped,proofs);});}
 /** DELETE_CHAR: the ped goes now if it is here, and is refused on arrival if it is not. */
 delete(handle:number){
  const said=this.said.get(handle);
  if(said){this.cancelHeldTransfers(said);this.setRide(handle,said,undefined);}
  this.pool.delete(handle);this.said.delete(handle);this.borrowed.delete(handle);
 }
 /** SCRASH3 gives a released driver a parking sequence. HEIST4
  * tells a pedestrian to flee immediately after releasing him.
  * CAT2 (1270837) releases the roadblock officers before changing their relationships,
  * including drivers and passengers who are still seated. Cleanup gives up ownership.
  * GetAtRef continues to resolve the same actor until the world removes it. */
 releaseToPopulation(handle:number){
  const said=this.said.get(handle);
  if(!said||this.forgetIfGone(handle))return false;
  if(!said.populationOwned){
   if(!said.keepTask&&this.isMissionRider(handle))this.pool.apply(handle,ped=>this.host.releaseFollower?.(handle,ped));
   said.populationOwned=true;said.claimedSeat=undefined;
   this.pool.apply(handle,ped=>this.host.release(ped,!!said.keepTask));
  }
  return true;
 }
 /** MARK_CHAR_AS_NO_LONGER_NEEDED: the ped stays for the streamer to reclaim and the script lets go of it. */
 markNoLongerNeeded(handle:number){
  if(this.forgetIfGone(handle))return;
  const keepTask=!!this.said.get(handle)?.keepTask;
  // apply may run after the handle was retired. Do not look its flags
  // up again then, as that would recreate the record for a released ped.
  const detach=!keepTask&&this.isMissionRider(handle);
  this.pool.apply(handle,ped=>{
   if(detach)this.host.releaseFollower?.(handle,ped);
   this.host.release(ped,keepTask);
  });
  this.pool.markNoLongerNeeded(handle);this.said.delete(handle);this.borrowed.delete(handle);
 }
}
