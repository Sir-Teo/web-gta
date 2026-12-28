import {Quaternion,Vector3} from 'three';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import RAPIER from '@dimforge/rapier3d-compat';
import {PED_MASS,PLAYER_CAR_DAMAGE,PLAYER_TRAIN_DAMAGE,pedVehicleImpact,trainDirectImpact,trainPedSpeed,playerCarScan,playerCarReaction,type PlayerCarResponse} from '../combat/nativeCarPedHit';
import {WEAPON} from '../combat/nativeDamageAnim';
import {canHitPed,protectsFormerRider,scanSimpleCar,vehiclePedContact,type PedVehicle} from './vehiclePedContact';
import type {Simulation} from './Simulation';
import type {WorldCar} from './WorldCar';
import {isVehicleCollisionPart} from './nativeVehicleBody';

/* Vehicles striking the player on foot: the ped branch of CPhysical::ApplyCollision
 * (carHitsPed) and the on-foot scanner's direction and intensity tests (playerCarScan).
 * Car and player colliders sit in solver groups that skip each other, so a car no longer
 * meets the kinematic player as an immovable wall. The browser y-up frame maps native
 * (x, y, z) to (x, z, -y). */

type V={x:number;y:number;z:number};
const toNative=(v:V):V=>({x:v.x,y:-v.z,z:v.y}),fromNative=(v:V):V=>({x:v.x,y:v.z,z:-v.y});

export interface PlayerCarHitHooks {
 /** A car the player is getting into or out of. */
 excluded?:PedVehicle;
}
/** A train carriage as the player's striker: no driver, and ProcessCollisionSectorList's train branch decides the hurt. */
export interface TrainStriker {car:{body:RAPIER.RigidBody};nativeBody:WorldCar['nativeBody'];boundRadius:number;occupied:boolean;train:true}
type Striker=PedVehicle|TrainStriker;
const isTrain=(v:Striker):v is TrainStriker=>'train' in v&&v.train===true;
export interface PlayerCarHit {car:Striker;response:PlayerCarResponse;hurt:boolean}

/** One fixed step, before the world step: every enabled car touching the player. */
export function carsStrikePlayer(sim:Simulation,cars:Iterable<Striker>,hooks:PlayerCarHitHooks={}){
 const hits:PlayerCarHit[]=[];
 if(sim.playerUsesCollision===false||!sim.playerBody.isEnabled()||!sim.playerCollider.isEnabled()||sim.player.health<=0)return hits;
 const at=sim.playerBody.translation();
 let strongest:ReturnType<typeof strike>,direct=false;
 for(const car of cars){
  if('disposed' in car&&car.disposed)continue;
  const body=car.car.body;
  if(car===hooks.excluded||car.occupied||!body.isEnabled()||sim.ignoresPair?.(sim.playerBody,body))continue;
  const c=body.translation(),reach=(car.boundRadius??Infinity)+1.2;if((c.x-at.x)**2+(c.z-at.z)**2>reach*reach)continue;
  const candidate=strike(sim,car,at);
  if(!candidate)continue;
  hits.push(candidate.hit);
  sim.pushingBodies.add(body.handle);
  if(candidate.direct){
   if(!direct){candidate.resolve();direct=candidate.hit.hurt;}
  }else if(!strongest||candidate.intensity>strongest.intensity)strongest=candidate;
 }
 // SetDamagedPieceRecord keeps the strongest unadjusted impact across
 // vehicles. Each still transfers momentum, but CJ is scanned only once.
 if(!direct)strongest?.resolve();
 return hits;
}

function strike(sim:Simulation,car:Striker,at:V){
 const body=car.car.body,physics=car.nativeBody,swimming=sim.player.swimming;
 const own=swimming?sim.lastMove.velocity:sim.lastMove.walk??sim.lastMove.velocity;
 const train=isTrain(car),onRails=train&&body.isKinematic();
 if('promoteSimpleContact' in car&&car.scriptStatus===2&&!scanSimpleCar(car,sim.player.position))return;
 const frame='pedestrianContactFrame' in car?car.pedestrianContactFrame():undefined;
 const contact=vehiclePedContact(body,physics,at,sim.playerBody.rotation(),
  {x:own.x+sim.collisionPush.x,y:frame&&!sim.player.grounded?sim.player.verticalSpeed:0,z:own.z+sim.collisionPush.z},frame,onRails);
 if(!contact)return undefined;
 const {impact,normal,linear:linvel}=contact;
 // Keep the ordinary supporting surface in the controller sweep.
 // An advancing ramp can still lift CJ through its powered face.
 const support=sim.player.grounded&&!swimming?sim.standingOnBody?.():undefined;
 if(!contact.powered&&normal.y<-.7&&(train||support?.body===body)&&sim.player.grounded)return;
 const addCarForce=(force:V)=>{if(!body.isDynamic()||'fixedPedCollision' in car&&car.fixedPedCollision)return;const dv=fromNative(force),v=body.linvel();body.setLinvel({x:v.x+dv.x/physics.mass*50,y:v.y+dv.y/physics.mass*50,z:v.z+dv.z/physics.mass*50},true);};
 if('recordPedestrianImpact' in car){
  const {heading,grounded}=sim.player;
  const forward=grounded&&!swimming?own.x*Math.sin(heading)+own.z*Math.cos(heading):0;
  car.recordPedestrianImpact(sim.playerCollider,contact,heading,forward*sim.world.timestep);
 }
 addCarForce(impact.vehicleForce);
 // The car's collision and the player's capsule share no solver, so nothing else separates them: the part of the
 // capsule inside the car is carried out along the contact normal, flat on the ground (CPhysical::ProcessCollision
 // moves colliding entities apart before it applies their impulses).
 let depth=0,out={x:0,z:0};
 for(let i=0;i<body.numColliders();i++){const c=body.collider(i);if(!canHitPed(physics,c))continue;
  const k=c.contactShape(sim.playerCollider.shape,at,sim.playerBody.rotation(),0);
  if(k&&k.distance<depth){const l=Math.hypot(k.normal1.x,k.normal1.z);if(l>1e-3){depth=k.distance;out={x:k.normal1.x/l,z:k.normal1.z/l};}}}
 if(depth<0){sim.collisionShift.x+=out.x*-depth;sim.collisionShift.z+=out.z*-depth;}
 // The impulse stays in the move speed. The player's own walk comes from its animation and is set
 // again next frame, so only what the car adds beyond stopping that walk carries on.
 const change=fromNative(impact.pedForce),walkIn=swimming?0:Math.max(0,own.x*normal.x+own.z*normal.z);
 if(contact.powered&&change.y>0)sim.player.verticalSpeed=(sim.player.grounded?0:sim.player.verticalSpeed)+change.y/PED_MASS*50;
 sim.collisionPush.x+=change.x/PED_MASS*50+walkIn*normal.x;sim.collisionPush.z+=change.z/PED_MASS*50+walkIn*normal.z;
 // The controller centre changes with stance. Native geometry checks
 // use the pedestrian origin and the vehicle's actual rotated COL box.
 const current=body.linvel(),origin=body.translation(),q=new Quaternion().copy(body.rotation());
 const relative=toNative({x:at.x-origin.x,y:at.y-origin.y+PED_ORIGIN_HEIGHT-(sim.playerCenterHeight??.9),z:at.z-origin.z});
 const axis=(x:number,y:number,z:number)=>toNative(new Vector3(x,y,z).applyQuaternion(q));
 const up=axis(0,1,0),walkDot=swimming?0:-(own.x*normal.x+own.z*normal.z)/50;
 const speed=toNative({x:current.x/50,y:current.y/50,z:current.z/50});
 const directTrain=train&&trainDirectImpact(contact.moveSpeed,{x:-normal.x,y:normal.z,z:-normal.y},sim.knockdown>0);
 const pinnedTrain=onRails&&sim.playerStuck&&sim.player.grounded&&!sim.playerStandingOnEntity&&
  Math.fround(speed.x**2+speed.y**2+speed.z**2)>Math.fround(.0001);
 const directIntensity=directTrain?impact.pedIntensity*2:pinnedTrain?15:0;
 const response:PlayerCarResponse=pedVehicleImpact(directIntensity,-normal.y,true)==='rammed'?
  {killWithCar:directIntensity,event:{kind:'hit',intensity:directIntensity}}:playerCarScan({
   right:axis(1,0,0),forward:axis(0,0,-1),up,relative,boundsMin:physics.boundsMin,boundsMax:physics.boundsMax,
   speed,normalZ:-normal.y,walkDot,intensity:impact.pedIntensity,stuck:sim.playerStuck,standing:sim.player.grounded&&!swimming,
  });
 const hit:PlayerCarHit={car,response:{event:{kind:'none'}},hurt:false};
 const resolve=()=>{
  hit.response=response;
  // SimpleFall owns the lie timer too. A train's direct call can
  // install +180 before the minimum damage check (0x598980–9d0).
  if(sim.knockdownGetUp>0&&sim.knockdown>sim.knockdownGetUp){
   if(!sim.ignoredExitVehicle&&(directTrain||response.event.kind==='hit'))sim.ignoreVehicleOnExit(body);
   return;
  }
  // KillPedWithCar 0x5989d4–0x598a2c. The shove precedes the injury
  // checks. A boat or fixed-wing aircraft remembers its most recent rider.
  if(support&&isVehicleCollisionPart(support.hit.collider)||
    !train&&sim.lastVehicleBody===body&&protectsFormerRider(car))return;
  if(sim.knockdown>0&&!directTrain||response.event.kind!=='hit'||
   pedVehicleImpact(response.event.intensity,-normal.y,true)!=='rammed')return;
  hit.hurt=true;
  const from={x:at.x-linvel.x,z:at.z-linvel.z};
  const accepted=sim.damagePlayer(train?PLAYER_TRAIN_DAMAGE:PLAYER_CAR_DAMAGE,false,{weapon:WEAPON.rammedByCar,from,fall:!swimming},{car});
  // KillPedWithCar 0x598c18–48 only retains a player's striker for a
  // wall pin, a train or a downward-facing pedestrian contact.
  if(accepted&&(train||sim.playerStuck||Math.fround(-normal.y)<Math.fround(-.8)))sim.ignoreVehicleOnExit(body);
  // A ram replaces horizontal speed. A lesser shove adds to the current stroke.
  if(swimming&&(train||!sim.playerStuck))sim.player.swimVel={x:0,z:0};
  if(train){
   const v=toNative({x:own.x+sim.collisionPush.x,y:sim.player.verticalSpeed,z:own.z+sim.collisionPush.z});
   const moved=fromNative(trainPedSpeed(v,toNative(current),sim.playerStuck));
   sim.collisionPush.x=moved.x;sim.collisionPush.z=moved.z;
  }else if(!sim.playerStuck){
   sim.collisionPush.x=current.x*.75;sim.collisionPush.z=current.z*.75;
  }
  sim.player.verticalSpeed=0;
  if(!body.isDynamic())return;
  const {arm,impulse}=playerCarReaction(relative,up,toNative(current),physics.mass,'isBike' in car&&car.isBike);
  const force=fromNative(impulse),point=fromNative(arm),com=body.worldCom(),spin=body.angvel();
  const lever=new Vector3().addVectors(origin,point).sub(com);
  const dw=lever.cross(force).multiplyScalar(1/physics.turnMass);
  body.setLinvel({x:current.x+force.x/physics.mass,y:current.y+force.y/physics.mass,z:current.z+force.z/physics.mass},true);
  body.setAngvel({x:spin.x+dw.x,y:spin.y+dw.y,z:spin.z+dw.z},true);
 };
 return {hit,resolve,intensity:Math.fround(impact.pedIntensity),direct:response.killWithCar!==undefined};
}
