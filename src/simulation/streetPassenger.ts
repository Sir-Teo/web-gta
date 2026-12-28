import type {CarEntry,PopulationScriptSeat,StreetPassenger} from './CarEntry';
import type {WorldCar} from './WorldCar';
import type {PassengerKeep,WorldPedestrians} from './WorldPedestrians';

/** The active weapon is selected synchronously, before the model loads. */
export function passengerWeaponType(keep:PassengerKeep){
 return keep.weaponType??keep.weapon?.info.type;
}

/** Scripts address the same street ped during a ride. The seat keeps
 * ownership of damage, animation and exit. A wound can replace its
 * retained state, so a script must read that state on each access. */
export function streetPassengerReference(entry:CarEntry,car:WorldCar,passenger:StreetPassenger,modelName:string,crowd?:Pick<WorldPedestrians,'loadHeldWeapon'>){
 const state=()=>passenger.keep as PassengerKeep;
 // The weapon's magazine survives changes of firing task. A population
 // gun without a script count starts with CPopulation's 25001 rounds.
 const weapon={
  get type(){return passengerWeaponType(state())??0;},
  get ammo(){return state().totalAmmo??25001;},set ammo(value){state().totalAmmo=value;},
  get rounds(){return state().rounds;},set rounds(value){state().rounds=value;},
  get reload(){return state().reload;},set reload(value){state().reload=value;},
  get asset(){return state().weapon?.asset;},
 };
 let revision=0;
 function loadSelection(refresh=false){
  const keep=state(),type=passengerWeaponType(keep),current=++revision;
  if(!type||!refresh&&keep.weapon?.info.type===type)return;
  // The old on-foot request cannot install anything after boarding.
  // Resume the shared asset request, then check for a switch or removal.
  void crowd?.loadHeldWeapon(type,keep.weaponSkill)?.then(armed=>{
   if(revision===current&&!rider.gone&&passengerWeaponType(state())===type)state().weapon=armed;
  },()=>{ /* Script inventory remains available even without a model. */ });
 }
 const seat:PopulationScriptSeat={
  car,seat:passenger.seat,model:modelName,
  pedType:state().pedType??(passenger.gang!==undefined?`GANG${passenger.gang+1}`:'CIVMALE'),
  get weapon(){return passengerWeaponType(state());},
  get health(){return state().health;},
  set health(value){
   state().health=value;
   if(value<=0)entry.markPassengerDead(passenger);
  },
  get armour(){return state().armour??0;},
  set armour(value){state().armour=value;},
  // Reserve the recruit's seat throughout the departure delay and while
  // its walker loads, just as an animated crew member owns a seat.
  get exiting(){return entry.passengerExiting(passenger);},
  exists:()=>entry.passengerVehicle(passenger)===car,
  remove:()=>entry.removePassenger(passenger),
 };
 const rider={
  rider:true as const,streetPassenger:passenger,populationSeat:seat,
  get streetExit(){return entry.passengerRestoration(passenger);},
  car,seat:passenger.seat-1,model:passenger.modelRef,pedType:seat.pedType,
  heading:car.heading(),gone:false,
  get follow(){return passenger.follow;},
  get hidden(){return state().hidden;},set hidden(value){state().hidden=value;},
  get neverLeavesGroup(){return state().neverLeavesGroup;},set neverLeavesGroup(value){state().neverLeavesGroup=value;},
  get ranges(){return state().ranges;},set ranges(value){state().ranges=value;},
  mountedPosition:()=>entry.livePassengerPosition(car,passenger),
  get accuracy(){return state().gunAccuracy??60;},set accuracy(value){state().gunAccuracy=value;},
  get shootingRate(){return state().shootingRate;},set shootingRate(value){state().shootingRate=value;},
  get weapon(){return seat.weapon===undefined?undefined:weapon;},
  set weapon(value:{type:number;ammo:number;rounds?:number;reload?:number}|undefined){
   const keep=state();
   if(keep.weapon?.info.type!==value?.type)keep.weapon=undefined;
   keep.weaponType=value?.type;keep.totalAmmo=value?.ammo;
   keep.rounds=value?.rounds;keep.reload=value?.reload;
   if(!value){passenger.driveBy=undefined;passenger.groupDriveBy=undefined;}
   loadSelection();
  },
  get weaponSkill(){return state().weaponSkill;},
  set weaponSkill(skill:number|undefined){
   const keep=state();
   if(keep.weaponSkill===skill)return;
   keep.weaponSkill=skill;
   loadSelection(true);
  },
  // Script orders and firing queries share the task stepped by the passenger loop.
  get driveBy(){return passenger.driveBy;},set driveBy(value){passenger.driveBy=value;},
  get groupDriveBy(){return passenger.groupDriveBy;},set groupDriveBy(value){passenger.groupDriveBy=value;},
  get health(){return seat.health;},set health(value){seat.health=value;},
  get armour(){return seat.armour;},set armour(value){seat.armour=value;},
  get money(){return state().money;},set money(value:number){state().money=value;},
  get moneyByScript(){return state().moneyByScript;},set moneyByScript(value:boolean|undefined){state().moneyByScript=value;},
  get defendMult(){return state().defendMult;},set defendMult(value){state().defendMult=value;},
  get proofs(){return state().proofs;},set proofs(value){state().proofs=value;},
  get invulnerable(){return !!state().onlyDamagedByPlayer;},set invulnerable(value){state().onlyDamagedByPlayer=value;},
  get lastDamagedBy(){return state().lastDamagedBy;},set lastDamagedBy(value){state().lastDamagedBy=value;},
  get lastWeaponDamage(){return state().lastWeaponDamage;},set lastWeaponDamage(value){state().lastWeaponDamage=value;},
  get bulletProofVest(){return state().bulletProofVest;},set bulletProofVest(value){state().bulletProofVest=value;},
  get noCriticalHits(){return state().noCriticalHits;},set noCriticalHits(value){state().noCriticalHits=value;},
  get canBeShotInVehicle(){return state().canBeShotInVehicle;},set canBeShotInVehicle(value){state().canBeShotInVehicle=value;},
  get doesntDropWeaponsWhenDead(){return state().doesntDropWeaponsWhenDead;},set doesntDropWeaponsWhenDead(value){state().doesntDropWeaponsWhenDead=value;},
  get signalAfterKill(){return state().signalAfterKill;},set signalAfterKill(value){state().signalAfterKill=value;},
  get druggedUp(){return state().druggedUp;},set druggedUp(value){state().druggedUp=value;},
  get druggedSeed(){return state().druggedSeed;},set druggedSeed(value){state().druggedSeed=value;},
  get deathPickupsPersist(){return state().deathPickupsPersist;},set deathPickupsPersist(value){state().deathPickupsPersist=value;},
  get neverTargeted(){return state().neverTargeted;},set neverTargeted(value){state().neverTargeted=value;},
  get targetPriority(){return state().targetPriority;},set targetPriority(value){state().targetPriority=value;},
  get acquaintance(){return state().acquaintance;},set acquaintance(value){state().acquaintance=value;},
 };
 loadSelection();
 return rider;
}
