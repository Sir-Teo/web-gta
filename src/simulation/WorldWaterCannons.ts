import {Quaternion,Vector3} from 'three';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import type {Simulation} from './Simulation';
import type {WorldCar} from './WorldCar';
import {
 CANNON_DEFAULT_NOZZLE,WATER_CANNON_COUNT,WaterCannon,cannonDirection,cannonEmission,
 type CannonAim,type CannonRenderInput,type CannonSection,type V3,waterCannonContact,waterCannonResponse,
} from './nativeWaterCannon';

const toNative=({x,y,z}:V3,k=1)=>({x:x*k,y:-z*k,z:y*k});
const STEP=50/30;

/** FireTruckControl uses the same moving nozzle for the player and responding engines. */
export function fireTruckEmission(car:WorldCar,aim:CannonAim,randomInt:number){
 const body=car.car.body,q=new Quaternion().copy(body.rotation()),local=cannonDirection(aim);
 const direction=new Vector3(local.x,local.z,-local.y).applyQuaternion(q);
 const node=car.car.frameWorldPosition('misc_a'),fallback=CANNON_DEFAULT_NOZZLE;
 const nozzle=node??new Vector3(fallback.x,fallback.z,-fallback.y).applyQuaternion(q).add(body.translation());
 // GetSpeed measures rotation about the centre of mass, not the chassis origin.
 return cannonEmission({direction:toNative(direction),nozzle:toNative(nozzle),fromNode:!!node,
  carPosition:toNative(body.worldCom()),moveSpeed:toNative(body.linvel(),1/50),turnSpeed:toNative(body.angvel(),1/50),
  timeStep:STEP,swat:car.modelId===601,randomInt});
}

/** The player participates in the same collidable ped scan as the street population. */
export function pushPlayerWithWater(sim:Simulation,sections:readonly CannonSection[],smoke:(point:V3,velocity:V3)=>void){
 if(sections.length<2||sim.player.health<=0||sim.playerHeld||sim.playerFrozen||!sim.playerBody.isEnabled()||!sim.playerCollider.isEnabled())return;
 const p=toNative(sim.player.position);p.z+=PED_ORIGIN_HEIGHT;
 const hit=waterCannonContact(sections)(p);if(!hit)return;
 const speed=toNative(sim.playerVelocity(),1/50);speed.z=sim.player.verticalSpeed/50;
 const response=waterCannonResponse(speed,hit.speed,sim.player.heading,STEP,sim.knockdown<=0&&!sim.playerFallHeld?.());
 for(const v of response.mist)smoke(p,v);
 // The measured speed includes the last collision impulse. Carry it only once as airborne momentum.
 sim.collisionPush={x:0,z:0};
 sim.player.grounded=false;
 sim.setPlayerVelocity(response.velocity);
 return response.clip;
}

type CannonAudio={
 service:(index:number,cannon:WaterCannon)=>void;
 render:(index:number,point:V3|undefined)=>void;
};

/** CWaterCannons::UpdateOne (Android 0x5fa1d8). Three shared slots keep their index until the jet drains. */
export class WorldWaterCannons {
 readonly slots=Array.from({length:WATER_CANNON_COUNT},()=>new WaterCannon());
 private readonly ids=new WeakMap<object,number>();
 private nextId=1;
 private playerId=0;
 private readonly draws=this.slots.map(()=>({drawn:0,splash:null as V3|null}));

 input(owner:object,nowMs:number,section:ReturnType<typeof cannonEmission>,player=false){
  // Rapier handles encode an index and generation in floating-point bits. Adding one loses that identity.
  let id=this.ids.get(owner);
  if(id===undefined){id=this.nextId++;this.ids.set(owner,id);}
  const slot=this.slots.find(c=>c.id===id)??this.slots.find(c=>!c.id);
  if(!slot)return;
  if(player)this.playerId=id;
  slot.newInput(id,nowMs,section.start,section.end);
  return slot;
 }

 update(nowMs:number,frame:number,audio:CannonAudio|undefined,extinguish:(point:V3)=>void,push:(sections:ReturnType<WaterCannon['sections']>)=>void){
  for(const [index,cannon] of this.slots.entries()){
   // Service reads the just-written nozzle section before gravity, movement and the write-index advance.
   audio?.service(index,cannon);
   if(cannon.update(nowMs,STEP,frame,index,extinguish))push(cannon.sections());
  }
 }

 render(input:CannonRenderInput,audio:CannonAudio|undefined,draw:(index:number,geometry:ReturnType<WaterCannon['renderGeometry']>)=>void){
  for(const [i,cannon] of this.slots.entries()){
   const state=this.draws[i];
   if(!cannon.id&&!state.drawn&&!state.splash)continue;
   const geometry=cannon.renderGeometry(input);
   state.drawn=geometry.positions.length/3;
   state.splash=geometry.splash?.point??null;
   audio?.render(i,geometry.splash?.point);
   draw(i,geometry);
  }
 }

 snapshot(){
  const slots=this.slots.map((c,i)=>{
   const points=c.sections().map(({point:p})=>[+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1)]);
   return {id:c.id,sections:points.length,points,...this.draws[i]};
  });
  const player=slots.find(s=>s.id&&s.id===this.playerId);
  return {...(player??{id:0,sections:0,points:[],drawn:0,splash:null}),slots};
 }
}
