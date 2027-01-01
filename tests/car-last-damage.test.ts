import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,describe,expect,test} from 'vitest';
import {Quaternion,Vector3} from 'three';
import {WorldCar} from '../src/simulation/WorldCar';
import {readVehiclePairs,RoadRecoil} from '../src/simulation/vehiclePropContacts';
import {carDamageHost} from '../src/simulation/carDamageHost';
import {ScmThread,type ScmThreadHost,type ScmWorldCommands} from '../src/engine/ScmThread';
import {ScmGameState} from '../src/engine/ScmGameState';
import {checkDamagedWeaponType} from '../src/engine/ScmGameCommands';
import {scmOpcode} from '../src/engine/scmOpcodes';

const car=(extra:object={})=>({wrecked:false,canBeDamaged:true,occupied:false,health:1000,lastWeaponDamage:-1,blowUp(){this.wrecked=true;},...extra} as any);
const damage=(target:any,amount:number,explosive=false,options:object={})=>(WorldCar.prototype as any).damage.call(target,amount,undefined,explosive,undefined,options);

describe('automobile collision damage record',()=>{
 beforeAll(async()=>{await RAPIER.init();});

 function fixture(world:RAPIER.World,box:boolean){
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
  const collider=world.createCollider((box?RAPIER.ColliderDesc.cuboid(1,.5,1):RAPIER.ColliderDesc.ball(1)).setMass(1500),body);
  const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(.5,1,1).setTranslation(1.47,0,0));
  const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
   sim:{world,playerCollider:{handle:-1}},car:{body,sources:new Map()},mass:1500,turnMass:2000,collisionDamageMultiplier:1,boundsMaxX:1,
   health:1000,canBeDamaged:true,canBeVisiblyDamaged:false,lastWeaponDamage:-1,stepPairs:[],touchedScratch:new Set(),stepBodyContacts:new Set(),audio:{contactWheels:0},
  });
  const tick=()=>{
   car['stepVelocity']={...body.linvel()};
   car['stepTurn']={...body.angvel()};
   world.step();
   readVehiclePairs(world,body,car['stepPairs']);
   car['collisionDamage'](car['collisions'](car['resolveProps']()));
  };
  const impulses=(other:RAPIER.Collider)=>{
   const hits:number[]=[];
   world.contactPair(collider,other,m=>{for(let i=0;i<m.numContacts();i++)hits.push(m.contactImpulse(i)/50);});
   return hits;
  };
  return {body,car,collider,wall,tick,impulses};
 }

 function impactPair(world:RAPIER.World){
  const a=fixture(world,false),b=fixture(world,false);
  world.removeCollider(a.wall,true);world.removeCollider(b.wall,true);
  b.body.setTranslation({x:2,y:0,z:0},true);
  a.body.setLinvel({x:10,y:0,z:0},true);
  for(const [self,other] of [[a,b],[b,a]]){
   Object.assign(self.car,{input:{suspension:{makeMassTwiceAsBig:false}},otherCar:()=>other.car,
    stepVelocity:self.body.linvel(),stepTurn:self.body.angvel()});
  }
  return {a,b};
 }

 test.each(['first','second','detached','heavy'])('both road vehicles record the same impact with the tractor %s',mode=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {a,b}=impactPair(world);
   world.step();
   let flipped:boolean|undefined;
   world.contactPair(a.collider,b.collider,(_,f)=>{flipped=f;});
   expect(flipped).toBeDefined();
   const [first,second]=flipped?[b.car,a.car]:[a.car,b.car];
   const tractor=mode==='second'?second:first;
   if(mode!=='detached'){
    const trailer=fixture(world,false);
    trailer.body.setTranslation({x:20,y:0,z:0},true);
    Object.assign(trailer.car,{mass:3000});
    tractor.towedVehicle=trailer.car;
   }
   if(mode==='heavy')second['input'].suspension.makeMassTwiceAsBig=true;
   // MassMultB is replaced even when the struck vehicle is heavy.
   // Only the tractor in the initiating position changes the result.
   const factor=mode==='first'||mode==='heavy'?3:1;
   const expected=10/50*1.05/(1/1500+1/(1500*factor));
   for(const self of [a,b]){
    readVehiclePairs(world,self.body,self.car['stepPairs']);
    const hit=self.car['collisions'](undefined);
    expect(hit?.intensity).toBeCloseTo(expected,4);
   }
  }finally{world.free();}
 });

 test('a cab and its own trailer retain contact records without a hard chassis hit',()=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {a,b}=impactPair(world);
   a.car.towedVehicle=b.car;b.car.towingVehicle=a.car;
   world.step();
   for(const [self,other] of [[a,b],[b,a]]){
    readVehiclePairs(world,self.body,self.car['stepPairs']);
    expect(self.car['collisions'](undefined)).toBeUndefined();
    expect(self.car.hasBodyContact(other.car)).toBe(true);
   }
  }finally{world.free();}
 });

 test.each([false,true])('opposing contact impulses cancel before recoil, reversed %s',reverse=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {body}=fixture(world,false),peer=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
   const point={x:1,y:0,z:0},down={x:0,y:-1,z:0},up={x:0,y:1,z:0};
   const solve=(opposing:number)=>{
    const response=new RoadRecoil();
    const add=()=>response.add(peer,down,30000,point,1500);
    if(reverse)add();
    response.add(peer,up,opposing);
    if(!reverse)add();
    body.setLinvel({x:0,y:0,z:0},true);
    response.apply(body,false);
    return body.linvel().y;
   };
   expect(solve(30000)).toBe(0);
   expect(solve(31000)).toBe(0);
   expect(solve(29250)).toBeCloseTo(.35);
   expect(solve(1000)).toBeCloseTo(.7);
  }finally{world.free();}
 });

 test.each([false,true])('pre-existing overlap leaves the whole body pair to the solver, depth read first %s',first=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {body}=fixture(world,false),peer=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
   const point={x:1,y:0,z:0},normal={x:0,y:-1,z:0},zero={x:0,y:0,z:0};
   const a={move:zero,turn:{...zero,z:2},center:zero},b={move:zero,turn:zero,center:zero};
   const recoil=(depth:number)=>{
    const response=new RoadRecoil();
    const read=()=>response.overlap(peer,depth,.02,point,normal,a,b);
    if(first)read();
    response.add(peer,normal,1500,point,1500);
    if(!first)read();
    body.setLinvel(zero,true);
    response.apply(body,false);
    return body.linvel().y;
   };
   // Two radians per second at a one-metre arm covers four cm this step.
   expect(recoil(.04)).toBeCloseTo(.7);
   expect(recoil(.041)).toBe(0);
  }finally{world.free();}
 });

 test.each(['player','script','againstWall','uphill','roof','separating'])('road impact applies the contact force once with the %s lever',mode=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   world.timestep=.001;
   const a=fixture(world,false),b=fixture(world,false);
   world.removeCollider(a.wall,true);world.removeCollider(b.wall,true);
   // A contacted sphere one metre from the origin, half a metre
   // from the centre of mass. Keep the contact frictionless.
   a.collider.setMass(0);a.collider.setFriction(0);b.collider.setFriction(0);
   a.collider.setTranslationWrtParent({x:0,y:0,z:1});
   a.body.setAdditionalMassProperties(1500,{x:0,y:0,z:.5},{x:2000,y:2000,z:2000},{x:0,y:0,z:0,w:1},true);
   a.body.recomputeMassPropertiesFromColliders();
   const y=mode==='uphill'?.6:mode==='roof'?.8:0,x=Math.sqrt(1-y*y);
   b.body.setTranslation({x:2*x,y:-2*y,z:1},true);
   a.body.setLinvel({x:10*x,y:-10*y,z:0},true);
   if(mode==='againstWall')world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,1).setTranslation(0,-1.499,1).setFriction(0));
   for(const [self,other] of [[a,b],[b,a]])Object.assign(self.car,{
    occupied:true,scriptDriven:mode==='script',input:{suspension:{}},otherCar:()=>other.car,
    stepVelocity:self.body.linvel(),stepTurn:self.body.angvel(),
   });
   world.step();
   const v=a.body.linvel(),w=a.body.angvel();
   expect(w.y).toBeLessThan(-.1);
   readVehiclePairs(world,a.body,a.car['stepPairs']);
   if(mode==='separating'){
    // A cached solver impulse cannot turn a separating pair into a second hit.
    a.car['stepVelocity']={x:-10,y:0,z:0};
    expect(a.car['collisions'](undefined)).toBeUndefined();
    expect(a.body.angvel()).toEqual(w);
    return;
   }
   expect(a.car['collisions'](undefined)?.other).toBe(b.collider);
   // Full arm is 1 - .5. The player gets .8 * 1 - .5.
   const lever=mode==='script'||mode==='againstWall'?1:.6;
   expect(a.body.angvel().y).toBeCloseTo(w.y*lever,2);
   expect(a.body.linvel().x).toBeCloseTo(v.x,5);
   expect(a.body.linvel().y).toBeCloseTo(mode==='uphill'?-6+(v.y+6)*.3:v.y,4);
  }finally{world.free();}
 });

 test('a pedestrian competes on raw impulse before walking motion is subtracted, once per hit',()=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {car,collider,wall}=fixture(world,true);
   const ped=world.createCollider(RAPIER.ColliderDesc.ball(.35));
   const point={x:0,y:0,z:-1},normal={x:0,y:0,z:1};
   const record=(vehicleIntensity:number,forward:number)=>car.recordPedestrianImpact(ped,
    {impact:{vehicleIntensity},collider,point,normal},Math.PI,forward);
   const solid={collider,other:wall,point,normal,intensity:29};
   record(30,.1);record(28,0);
   car['collisionDamage'](solid);
   // The raw 30 beats 29, then loses 70 * .1 and falls below the threshold of 25.
   expect([car.collisionIntensity,car.health]).toEqual([30,1000]);
   car['collisionDamage'](undefined);
   expect(car.collisionIntensity).toBe(0);
   record(30,-.1);car['collisionDamage'](undefined);
   expect(car.health).toBeCloseTo(1000-(30-25)*.6/4,5);
   expect(car.lastWeaponDamage).toBe(-1);
   record(27,.1);car['collisionDamage'](solid);
   expect(car.collisionIntensity).toBe(29);
   expect(car.health).toBeCloseTo(1000-(30-25+29-25)*.6/4,5);
  }finally{world.free();}
 });

 test.each(['car','bike','passenger'])('ramming on duty checks the actual player %s ride and post-impact speeds',kind=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  const previous=WorldCar.onPlayerRammedLaw,ride=carDamageHost.playerVehicleBody;
  try{
   const {car,body,collider}=fixture(world,true);
   const peer=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
   const other=world.createCollider(RAPIER.ColliderDesc.ball(1),peer);
   const driver={modelId:400,car:{body:peer}} as WorldCar;
   if(kind==='car')car.playerVehicle=()=>driver;
   if(kind==='bike')car.playerBikeBody=()=>peer.handle;
   carDamageHost.playerVehicleBody=()=>peer.handle;
   let reports=0;
   WorldCar.onPlayerRammedLaw=()=>{reports++;};
   const hit=(speed:number,policeSpeed:number,intensity=100)=>{
    body.setLinvel({x:policeSpeed,y:0,z:0},true);
    peer.setLinvel({x:0,y:0,z:speed},true);
    car['collisionDamage']({collider,other,point:{x:0,y:0,z:0},normal:{x:0,y:0,z:1},intensity});
   };
   Object.assign(car,{modelId:596,lawEnforcer:false});
   hit(10,0);
   car.lawEnforcer=true;
   hit(5,0);hit(6,7);hit(8,0,25);
   expect(reports).toBe(0);
   hit(6,6);
   expect(reports).toBe(1);
   hit(5.01,0);
   expect(reports).toBe(2);
  }finally{
   WorldCar.onPlayerRammedLaw=previous;
   carDamageHost.playerVehicleBody=ride;
   world.free();
  }
 });

 test('interiors reduce front and rear vehicle impacts above the forward dot limit',()=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {car,collider,wall}=fixture(world,true);
   const peer=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
   const other=world.createCollider(RAPIER.ColliderDesc.ball(1),peer);
   car.otherCar=handle=>handle===peer.handle?({modelId:400} as WorldCar):undefined;
   const hit=(z:number,indoors=true,target=other)=>{
    car['sim'].indoors=()=>indoors;
    car.health=1000;
    car['collisionDamage']({collider,other:target,point:{x:0,y:0,z:0},
     normal:{x:Math.sqrt(1-z*z),y:0,z},intensity:100});
    expect(car.collisionIntensity).toBe(100);
    return 1000-car.health;
   };
   for(const z of [-1,1,.401])expect(hit(z)).toBeCloseTo((100*.333-25)*.6/4,5);
   for(const loss of [hit(.4),hit(-.4),hit(0),hit(1,false),hit(1,true,wall)])
    expect(loss).toBeCloseTo((100-25)*.6/4,5);
  }finally{world.free();}
 });

 test('only-player damage records a wall impact without deducting health',()=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {body,car,tick}=fixture(world,true);
   car.onlyDamagedByPlayer=true;
   body.setLinvel({x:20,y:0,z:0},true);tick();
   expect(car.collisionIntensity).toBeGreaterThan(25);
   expect(car.health).toBe(1000);
  }finally{world.free();}
 });

 test('a hard wall hit does not inherit the weaker car contact or add up the entire manifold',()=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {body,car,collider,wall,tick,impulses}=fixture(world,true);
   const peer=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,0,1.98));
   const side=world.createCollider(RAPIER.ColliderDesc.cuboid(1,.5,1).setMass(1500),peer);
   car.otherCar=handle=>handle===peer.handle?carPeer:undefined;
   const carPeer:WorldCar=Object.assign(Object.create(WorldCar.prototype),{modelId:400,car:{body:peer}});
   body.setLinvel({x:20,y:0,z:.25},true);tick();

   const wallHits=impulses(wall),weaker=Math.max(...impulses(side));
   expect(weaker).toBeGreaterThan(0);
   expect(wallHits.filter(n=>n>0)).toHaveLength(4);
   // The wall normal is -X, so each point contributes the squared arm in Y and Z.
   const center=body.worldCom(),rotation=new Quaternion().copy(collider.rotation()),translation=collider.translation();
   const candidates:number[]=[];
   world.contactPair(collider,wall,(manifold,flipped)=>{
    for(let i=0;i<manifold.numContacts();i++){
     const local=flipped?manifold.localContactPoint2(i):manifold.localContactPoint1(i);
     if(!local)continue;
     const at=new Vector3().copy(local).applyQuaternion(rotation).add(translation);
     const squaredArm=(at.y-center.y)**2+(at.z-center.z)**2;
     candidates.push((20/50)*1.05/(1/1500+squaredArm/2000));
    }
   });
   const wallImpact=Math.max(...candidates);
   expect(wallImpact).toBeGreaterThan(weaker);
   expect(car.collisionIntensity).toBeCloseTo(wallImpact,3);
   expect(car.health).toBeCloseTo(1000-(wallImpact-25)*.6/4,4);
   expect(car.lastDamagedBy).toBeUndefined();
   expect(car.hasBodyContact(carPeer)).toBe(true);
   expect(car.lastWeaponDamage).toBe(-1);
   expect(car.collisionFx?.position.x).toBeGreaterThan(body.translation().x+.9);
  }finally{world.free();}
 });

 test('retained solver impulses do not damage a sleeping car again',()=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  try{
   const {body,car,wall,tick,impulses}=fixture(world,false);
   body.setLinvel({x:20,y:0,z:0},true);tick();
   const health=car.health;
   expect(health).toBeLessThan(1000);
   body.sleep();tick();
   expect(impulses(wall)[0]).toBeGreaterThan(25);
   expect(car.health).toBe(health);
   expect(car.collisionIntensity).toBe(0);
  }finally{world.free();}
 });
});

function ask(opcode:number,ints:number[],world:Partial<ScmWorldCommands>){
 const out:number[]=[opcode&0xff,opcode>>8&0xff];
 for(const value of ints){const bytes=new Uint8Array(4);new DataView(bytes.buffer).setInt32(0,value,true);out.push(1,...bytes);}
 const space=new Uint8Array(128);space.set(out,0);
 const host:ScmThreadHost={startScript(){},game:new ScmGameState(),world:{fade(){},...world} as ScmWorldCommands};
 const thread=new ScmThread(space,0,0,undefined,host);
 try{thread.run(0,1);}catch(error){if(!String(error).includes('watchdog'))throw error;}
 return thread.condition;
}

describe('who last damaged a car, and with what',()=>{
 test('InflictDamage keeps the weapon and the damager while the car has health',()=>{
  const target=car(),shooter={};
  damage(target,20,false,{weapon:22,by:{ped:shooter}});
  expect(target.lastWeaponDamage).toBe(22);expect(target.lastDamagedBy).toEqual({ped:shooter});
  // The player's harm is his own ped's; a blast is WEAPON_EXPLOSION and a fire WEAPON_FLAMETHROWER.
  damage(target,20,true,{byPlayer:true});
  expect(target.lastWeaponDamage).toBe(51);expect(target.lastDamagedBy).toEqual({player:true});
  damage(target,5,false,{kind:'fire'});
  // A native null source keeps the previous reference; a known other shooter replaces it.
  expect(target.lastWeaponDamage).toBe(37);expect(target.lastDamagedBy).toEqual({player:true});
  damage(target,5,false,{kind:'fire',byPlayer:false});expect(target.lastDamagedBy).toBeUndefined();
 });

 test('a car that refuses the damage keeps what it had',()=>{
  const proof=car({proofs:{bullet:true,explosion:false}});
  damage(proof,20,false,{weapon:31,by:{player:true}});
  expect(proof.lastWeaponDamage).toBe(-1);expect(proof.lastDamagedBy).toBeUndefined();
  // Only the player may hurt a bInvulnerable car.
  const guarded=car({onlyDamagedByPlayer:true});
  damage(guarded,20,false,{weapon:31,by:{ped:{}},byPlayer:false});
  expect(guarded.lastWeaponDamage).toBe(-1);
 });

 test('a blast that destroys a car arms the bomb timer; any other weapon blows it up at once',()=>{
  // CVehicle::InflictDamage (iOS 0x1004781b4): WEAPON_EXPLOSION sets m_wBombTimer to (rand() & 0x7FF) + 1000 and
  // m_pWhoDetonatedMe, and ProcessDelayedExplosion blows the car up when it runs out.
  for(let i=0;i<50;i++){
   const blasted=car({bombTimerMs:0,bombDetonatedByPlayer:false});
   expect(damage(blasted,1500,true,{byPlayer:true})).toBe(true);
   expect(blasted.wrecked).toBe(false);expect(blasted.health).toBe(0);
   expect(blasted.bombTimerMs).toBeGreaterThanOrEqual(1000);expect(blasted.bombTimerMs).toBeLessThanOrEqual(3047);
   expect(blasted.bombDetonatedByPlayer).toBe(true);
  }
  const shot=car();
  expect(damage(shot,1000,false,{weapon:31})).toBe(true);expect(shot.wrecked).toBe(true);
  // Health left survives: InflictDamage subtracts only while old health exceeds the damage.
  const scraped=car();expect(damage(scraped,999.5,false,{weapon:31})).toBe(false);expect(scraped.health).toBeCloseTo(.5,6);
  // A car already at 0, burning or counting down, takes nothing more and is not blown up early.
  const waiting=car({health:0,bombTimerMs:1500});
  expect(damage(waiting,100,false,{weapon:31})).toBe(false);
  expect(waiting.wrecked).toBe(false);expect(waiting.bombTimerMs).toBe(1500);
 });

 test('PC halves weapon damage only for the player vehicle at full completion',()=>{
  const previous=carDamageHost.fullCompletion;
  try{
   const mine=car({occupied:true});
   damage(mine,20,false,{weapon:28,by:null,byPlayer:false});
   expect(mine.health).toBe(980);
   carDamageHost.fullCompletion=()=>true;
   damage(mine,20,false,{weapon:28,by:null,byPlayer:false});
   expect(mine.health).toBe(970);
   const other=car();damage(other,20,false,{weapon:28});expect(other.health).toBe(980);
  }finally{carDamageHost.fullCompletion=previous;}
 });

 test('a weapon hit checks the actual law flag and the inflictor after destruction',()=>{
  const was=carDamageHost.onPlayerDamagedLaw;let stars=0;carDamageHost.onPlayerDamagedLaw=()=>{stars++;};
  const patrol=(extra={})=>car({modelId:596,lawEnforcer:true,abandoned:false,...extra});
  try{
   damage(patrol(),20,false,{weapon:22,byPlayer:true});
   // A flagged vehicle can lack a driver or use a civilian model.
   damage(patrol({abandoned:true,modelId:400,health:0}),20,true,{byPlayer:true});
   expect(stars).toBe(2);
   damage(patrol(),20,false,{weapon:22,by:{ped:{}}});
   damage(patrol({lawEnforcer:false}),20,false,{weapon:22,byPlayer:true});
   damage(patrol(),20,false,{weapon:22,byPlayer:true,by:{car:{}}});
   damage(patrol({proofs:{bullet:true}}),20,false,{weapon:22,byPlayer:true});
   // BlowUpCar clears the flag immediately. A delayed blast retains it until detonation.
   damage(patrol(),1000,false,{weapon:22,byPlayer:true});
   expect(stars).toBe(2);
   damage(patrol(),1000,true,{byPlayer:true,by:{player:true}});
   expect(stars).toBe(3);
  }finally{carDamageHost.onPlayerDamagedLaw=was;}
 });

 test('more than 10 of the player\'s harm adds 5 to 24 dollars of property damage',()=>{
  const was=carDamageHost.addPropertyDamage;const added:number[]=[];carDamageHost.addPropertyDamage=d=>{added.push(d);};
  try{
   for(let i=0;i<40;i++)damage(car(),11,false,{weapon:22,byPlayer:true});
   expect(added.length).toBe(40);expect(Math.min(...added)).toBeGreaterThanOrEqual(5);expect(Math.max(...added)).toBeLessThanOrEqual(24);
   // The strict property threshold applies after the PC completion reward.
   damage(car(),10,false,{weapon:22,byPlayer:true});damage(car(),50,false,{weapon:22,by:{ped:{}}});
   expect(added.length).toBe(40);
   damage(car({occupied:true}),10.5,false,{weapon:22,byPlayer:true});
   expect(added.length).toBe(41);
   const previous=carDamageHost.fullCompletion;
   try{
    carDamageHost.fullCompletion=()=>true;
    damage(car({occupied:true}),20,false,{weapon:22,byPlayer:true});
    expect(added.length).toBe(41);
    damage(car({occupied:true}),21,false,{weapon:22,byPlayer:true});
    expect(added.length).toBe(42);
   }finally{carDamageHost.fullCompletion=previous;}
  }finally{carDamageHost.addPropertyDamage=was;}
 });

 test('CDarkel::CheckDamagedWeaponType sorts the two wildcards',()=>{
  expect(checkDamagedWeaponType(-1,57)).toBe(false);
  expect(checkDamagedWeaponType(15,56)).toBe(true);expect(checkDamagedWeaponType(16,56)).toBe(false);
  for(const weapon of [0,16,22,38,45,51,52])expect(checkDamagedWeaponType(weapon,57)).toBe(true);
  // The parachute, a ram, a run over, drowning and a fall are no weapon.
  for(const weapon of [46,49,50,53,54])expect(checkDamagedWeaponType(weapon,57)).toBe(false);
  expect(checkDamagedWeaponType(22,22)).toBe(false);
 });

 test('HAS_CAR_BEEN_DAMAGED_BY_WEAPON takes a wildcard through the check and any other type as it is',()=>{
  const op=scmOpcode('HAS_CAR_BEEN_DAMAGED_BY_WEAPON');
  const world=(last:number)=>({vehicleLastWeaponDamage:()=>last});
  expect(ask(op,[5,49],world(49))).toBe(true);
  expect(ask(op,[5,57],world(49))).toBe(false);
  expect(ask(op,[5,56],world(8))).toBe(true);
  expect(ask(op,[5,57],world(31))).toBe(true);
  // A car nothing has hurt matches no type.
  expect(ask(op,[5,-1],world(-1))).toBe(false);
 });
});

describe('CEventVehicleDamageWeapon from InflictDamage',()=>{
 test('a ped\'s weapon harm the car survives tells its driver; a kill, another cause or an empty car does not',()=>{
  const was=WorldCar.prototype.onWeaponDamage;const heard:string[]=[];
  const driven=(extra:object={})=>car({autopilot:{},driverOut:false,onWeaponDamage:(s:string)=>heard.push(s),...extra});
  damage(driven(),20,false,{weapon:22,byPlayer:true});
  damage(driven(),20,false,{weapon:31,by:{ped:{}}});
  expect(heard).toEqual(['player','ped']);
  damage(driven(),2000,false,{weapon:31,byPlayer:true});
  damage(driven(),20,false,{kind:'fire'});
  damage(driven({autopilot:undefined}),20,false,{weapon:22,byPlayer:true});
  damage(driven({driverOut:true}),20,false,{weapon:22,byPlayer:true});
  expect(heard).toEqual(['player','ped']);
  expect(was).toBeUndefined();
 });
});
