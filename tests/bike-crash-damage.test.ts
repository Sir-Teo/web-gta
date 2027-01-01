import {afterEach,beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {scriptRiderBikeFall,type ScriptRiderDamageState} from '../src/vehicle/scriptRiderShot';
import {carDamageHost} from '../src/simulation/carDamageHost';
import {WorldBike} from '../src/simulation/WorldBike';

const host={...carDamageHost},originalLookup=WorldBike.vehicleByBody;
beforeAll(async()=>RAPIER.init());
const riders={scriptDriver:WorldBike.scriptDriver,onScriptRiderKnockedOff:WorldBike.onScriptRiderKnockedOff};
afterEach(()=>{Object.assign(carDamageHost,host);Object.assign(WorldBike,riders,{vehicleByBody:originalLookup});});

// CBike::VehicleDamage, PC 0x6B8EC0 and Android arm64 0x6B5F5C.
function crash(intensity:number,options:{
 player?:boolean;strong?:boolean;health?:number;proof?:boolean;disabled?:boolean;wrecked?:boolean;
 body?:number;up?:number;object?:boolean;onlyPlayer?:boolean;multiplier?:number;
}={}){
 const {body,up=0}=options;
 const bike=Object.assign(Object.create(WorldBike.prototype),{
  assets:{vehicle:{type:'bike'},handling:{values:{mass:500,collisionDamageMultiplier:options.multiplier??1}}},
  modelId:461,health:options.health??1000,onSideStand:true,wrecked:!!options.wrecked,occupied:!!options.player,
  onlyDamagedByPlayer:!!options.onlyPlayer,takeLessDamage:!!options.strong,canBeDamaged:!options.disabled,
  proofs:{collision:!!options.proof},stepVelocity:{x:0,y:0,z:-30},
  body:{isEnabled:()=>true,linvel:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})},
  propFor:()=>options.object?{}:undefined,
  strongestCollision:()=>({intensity,normal:{x:0,y:up,z:Math.sqrt(1-up*up)},
   other:{parent:()=>body===undefined?null:{handle:body,isFixed:()=>false}}}),
  knockOff(){},
 });
 const thrown=bike.collisionKnockOff();
 return {health:bike.health,stand:bike.onSideStand,thrown:!!thrown,weapon:bike.lastWeaponDamage,by:bike.lastDamagedBy};
}

test('bike threshold precedes handling and the first lethal collision leaves one health',()=>{
 expect(crash(25).health).toBe(1000);
 expect(crash(29,{multiplier:2}).health).toBe(998);
 expect(crash(60,{health:5}).health).toBe(1);
 expect(crash(60,{wrecked:true}).health).toBe(1000);
 expect(crash(60,{strong:true}).health).toBeCloseTo(1000-35/12);
});

test('PC reduces player impact only after full completion, independently of rider ejection',()=>{
 expect(crash(300,{player:true})).toEqual({thrown:true,stand:false,health:862.5});
 expect(crash(300,{player:true,strong:true}).health).toBeCloseTo(1000-275/6);
 carDamageHost.fullCompletion=()=>true;
 expect(crash(300,{player:true}).health).toBeCloseTo(1000-(150-25)/2);
});

test('collision proof keeps health, disabling damage also prevents stand release and ejection',()=>{
 expect(crash(300,{player:true,proof:true})).toEqual({health:1000,thrown:true,stand:false});
 expect(crash(300,{player:true,disabled:true})).toEqual({health:1000,thrown:false,stand:true});
});

test('the upward normal filter applies only to buildings',()=>{
 expect(crash(65,{up:.6}).health).toBe(990);
 expect(crash(65,{up:.61}).health).toBe(1000);
 expect(crash(65,{up:1,object:true}).health).toBe(990);
 expect(crash(65,{up:1,body:5}).health).toBe(990);
});

test('bike contact damage uses the actual rammer even for a player-only weapon target',()=>{
 carDamageHost.playerVehicleBody=()=>0;
 expect(crash(85,{onlyPlayer:true}).health).toBe(985);
 expect(crash(85,{body:0}).health).toBe(960);
 expect(crash(85,{body:0,strong:true}).health).toBe(995);
});

test('a collision-proof bike still records a vehicle impact before rejecting the loss',()=>{
 const car={modelId:400};
 WorldBike.vehicleByBody=handle=>handle===0?car:undefined;
 expect(crash(85,{body:0,proof:true})).toMatchObject({health:1000,weapon:49,by:{car}});
 expect(crash(85,{body:0,disabled:true}).by).toBeUndefined();
});

// Pedestrian forces precede stepVelocity, leaving no delta for the solver to report.
// Keep the actual record selection, bike damage, knock-off and both seat dispatches.
function pedestrianCrash(modelId:number,normal:{x:number;y:number;z:number},player=false,solid=70){
 const velocity={x:4,y:.25,z:-20},point={x:0,y:1,z:-1};
 const bike=Object.assign(Object.create(WorldBike.prototype),{
  assets:{vehicle:{type:'bike'},handling:{values:{mass:500,collisionDamageMultiplier:1}}},
  modelId,health:1000,occupied:player,recordingSlot:-1,stepVelocity:{...velocity},
  sim:{playerCollider:{},player:{heading:Math.PI},damagePlayer:vi.fn()},
  body:{isEnabled:()=>true,linvel:()=>velocity,rotation:()=>({x:0,y:0,z:0,w:1})},
  strongestCollision:()=>({intensity:solid,normal:{x:-1,y:0,z:0}}),
  knockOffSpot:()=>undefined,
 });
 const thrown:{seat:'driver'|0;clip:string;velocity:typeof velocity}[]=[];
 WorldBike.scriptDriver=()=>({skill:0,mode:0,gangDriveBy:false});
 WorldBike.onScriptRiderKnockedOff=(_,seat,clip,v)=>thrown.push({seat,clip,velocity:v});
 const record=(vehicleIntensity:number,n:typeof normal)=>bike.recordPedestrianImpact({},{
  impact:{vehicleIntensity},normal:n,point,
 },0,0);
 record(player?190:110,normal);
 record(65,{x:0,y:0,z:-1});
 const ejected=bike.collisionKnockOff();
 return {bike,thrown,ejected};
}

test.each([
 {model:461,side:1,clip:'kd_right',factor:.3},
 {model:481,side:-1,clip:'kd_left',factor:.2},
])('model $model throws both scripted riders along the reversed strongest pedestrian normal',({model,side,clip,factor})=>{
 const {bike,thrown,ejected}=pedestrianCrash(model,{x:side,y:0,z:0});
 expect(ejected).toBe(true);
 expect(thrown.map(t=>t.seat)).toEqual(['driver',0]);
 for(const rider of thrown){
  expect(rider.clip).toBe(clip);
  expect(rider.velocity.x).toBeCloseTo(4-side*factor*110/500*50);
  expect(rider.velocity.z).toBe(-20);
  expect(rider.velocity.y).toBeGreaterThanOrEqual(.25+3*50/70);
  expect(rider.velocity.y).toBeLessThanOrEqual(.25+(model===481?6:5)*50/70);
 }
 expect(bike.health).toBe(1000-(110-25)/4);
 bike.stepVelocity=bike.body.linvel();
 bike.collisionKnockOff();
 expect(thrown).toHaveLength(2);
});

test('a stronger solid contact supersedes the pending pedestrian strike',()=>{
 const {bike,thrown}=pedestrianCrash(461,{x:1,y:0,z:0},false,125);
 expect(bike.health).toBe(1000-(125-25)/4);
 expect(thrown.map(r=>r.clip)).toEqual(['kd_left','kd_left']);
 expect(thrown[0].velocity.x).toBeCloseTo(4+.3*125/500*50);
});

test('raw driver impact still throws the pillion when CJ has no safe landing spot',()=>{
 carDamageHost.fullCompletion=()=>true;
 // 190 * 800 / 500 * .42 * .6 = 76.608. Reducing the input to the
 // knock-off check by the health share a second time would suppress it.
 const {bike,thrown}=pedestrianCrash(461,{x:0,y:0,z:1},true);
 expect(bike.sim.damagePlayer).toHaveBeenCalledExactlyOnceWith(expect.closeTo(76.608*.05,5),true,
  {weapon:54,piece:3,bikeFall:true},{car:bike});
 expect(bike.health).toBeCloseTo(1000-(190*.5-25)/2);
 expect(thrown).toHaveLength(1);
 expect(thrown[0]).toMatchObject({seat:0,clip:'ko_skid_back'});
 expect(thrown[0].velocity.z).toBeCloseTo(-20-.3*190/500*50);
});

test('the initial fall leaves five HP even on the pillion, but hitting the ground can still kill',()=>{
 const sim=new Simulation();
 try{
  const bike=Object.assign(Object.create(WorldBike.prototype),{sim,playerPassengerSeat:1,passengerKnockOffSpot:()=>undefined});
  sim.player.health=6;sim.player.armour=35;
  bike.ejectRider(0,'kd_right',{x:1,y:3,z:0},{damage:9,playerDriver:false});
  expect(sim.player).toMatchObject({health:5,armour:35});
  expect(sim.lastDamageSource?.car).toBe(bike);
  expect(sim.damageEvents).toMatchObject([{weapon:54,piece:3,health:1,armour:0,died:false}]);
  sim.damagePlayer(30,true,{weapon:54});
  expect(sim.player.health).toBe(0);expect(sim.player.armour).toBe(35);
 }finally{sim.dispose();}
});

test('the initial fall scales by rider defence and bypasses armour, but not the torso vest flag or collision proof',()=>{
 const bike=Object.create(WorldBike.prototype),fall={damage:4,playerDriver:false};
 const rider:ScriptRiderDamageState={health:60,armour:25,invulnerable:true,defendMult:1.5,lastWeaponDamage:22};
 scriptRiderBikeFall(rider,bike,fall);
 expect(rider.health).toBe(60);
 fall.playerDriver=true;rider.bulletProofVest=true;
 scriptRiderBikeFall(rider,bike,fall);
 expect(rider.health).toBe(60);
 rider.bulletProofVest=false;rider.proofs={collision:true,bullet:false,melee:false,fire:false,explosion:false};
 scriptRiderBikeFall(rider,bike,fall);
 expect(rider).toMatchObject({health:60,armour:25,lastWeaponDamage:22});
 rider.proofs.collision=false;
 scriptRiderBikeFall(rider,bike,fall);
 expect(rider).toMatchObject({health:54,armour:25,lastWeaponDamage:54});
 expect(rider.lastDamagedBy?.car).toBe(bike);
 // At or below the floor no positive loss is recorded.
 rider.health=3;rider.lastWeaponDamage=22;rider.lastDamagedBy=undefined;
 scriptRiderBikeFall(rider,bike,fall);
 expect(rider).toMatchObject({health:5,armour:25,lastWeaponDamage:22});
 expect(rider.lastDamagedBy).toBeUndefined();
});
