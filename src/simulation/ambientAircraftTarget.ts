import {flyoverTarget,type FlyoverCandidate} from './ambientAircraft';
import type {NativeVec} from './nativeFlyingControl';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import type {WorldCar} from './WorldCar';
import type {WorldFleet} from './WorldFleet';
import type {WorldPlane} from './WorldPlane';
import type {WorldPedestrians,Pedestrian} from './WorldPedestrians';
import type {WorldTraffic} from './WorldTraffic';

export interface AmbientHeliFollow {
 target:()=>NativeVec|undefined;
 velocity:()=>NativeVec|undefined;
 onApproach:()=>void;
}

const native=(v:{x:number;y:number;z:number},height=0):NativeVec=>[v.x,-v.z,v.y+height];
function* pedestrians(world:WorldPedestrians):Generator<FlyoverCandidate<Pedestrian>>{
 for(const p of world.scanPeds){
  if(!world.helicopterTargetEligible(p))continue;
  const {heading,position}=p.actor.player;
  yield {entity:p,slot:p.id,position:native(position,PED_ORIGIN_HEIGHT),forward:[Math.sin(heading),-Math.cos(heading),0]};
 }
}
function* cars(fleet:WorldFleet,traffic:WorldTraffic):Generator<FlyoverCandidate<WorldCar>>{
 for(const car of fleet.cars){
  // The hovercraft is in WorldCar for its suspension, but has plane class 4.
  if(car.modelId===539||!car.trafficOrigin||car.missionCar||car.occupied||car.driverOut||car.wrecked||car.disposed)continue;
  const slot=fleet.vehicleSlot(car);
  if(slot===undefined||!traffic.scriptDriverInSeat(car))continue;
  const body=car.car.body,q=body.rotation();
  // Vehicle forward is local -Z in renderer space.
  const forward:NativeVec=[-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y),-2*(q.y*q.z-q.w*q.x)];
  yield {entity:car,slot,position:native(body.translation()),forward};
 }
}

/** 0x6d0210–0310 chooses just one pool. The pilot follows that entity until
 * its reference is released. Eligibility is only tested at selection time. */
export function ambientHeliFollow(plane:WorldPlane,from:NativeVec,player:NativeVec,ped:boolean,
 fleet:WorldFleet,world?:WorldPedestrians,traffic?:WorldTraffic):AmbientHeliFollow|undefined{
 if(ped){
  if(!world)return;
  const p=flyoverTarget(pedestrians(world),from,player);
  if(!p)return;
  world.helicopterDanger(p,()=>!plane.disposed&&plane.body.isValid()?plane.body.translation():undefined);
  const alive=()=>world.scanPeds.includes(p);
  return {
   target:()=>alive()?native(p.actor.player.position,PED_ORIGIN_HEIGHT):undefined,
   velocity:()=>alive()?native(world.velocityOf(p)):undefined,
   onApproach:()=>{if(alive())world.helicopterApproach(p);},
  };
 }
 if(!traffic)return;
 const car=flyoverTarget(cars(fleet,traffic),from,player);
 if(!car)return;
 const alive=()=>!car.disposed&&fleet.cars.has(car)&&car.car.body.isValid();
 return {
  target:()=>alive()?native(car.car.body.translation()):undefined,
  velocity:()=>alive()?native(car.car.body.linvel()):undefined,
  onApproach:()=>{if(alive())traffic.helicopterApproach(car);},
 };
}
