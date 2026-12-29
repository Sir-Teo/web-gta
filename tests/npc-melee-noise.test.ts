import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import {PED_PIECE} from '../src/combat/nativeDamageAnim';
import {globalSoundLevel} from '../src/ped/nativeSoundEvents';
import {Simulation} from '../src/simulation/Simulation';
import {PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

let sim:Simulation;
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{sim=new Simulation();});
afterEach(()=>sim.dispose());

function fixture(){
 const from={x:3,y:2,z:-5},to={x:3,y:2,z:-4.2};
 sim.player.position={...to};
 const attacker={
  actor:{player:{position:from,heading:0}},collider:{handle:21},attackMult:1,
  stagger:0,meleeCooldown:0,headingChange:10,down:0,health:100,
  view:{playMeleeReaction:vi.fn(),reactionDuration:()=>1,hasReaction:()=>false,
   setWeaponAim:vi.fn(),setWeaponPose:vi.fn()},
 };
 const view={reactionName:'',update:vi.fn(),hitSpheres:()=>[
  {center:{...to,y:3},radius:.2,piece:3},{center:{...to,y:3.5},radius:.2,piece:9},
 ]};
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(to.x,to.y+1,to.z));
 const foe={actor:{player:{position:to}},view,body,collider:sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setSolverGroups(PED_SOLVER_GROUPS),body),
  health:100,down:0,proofs:{melee:true}};
 sim.world.step();
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim,people:[attacker,foe],meleeRandom:()=>.25,playerView:()=>view,fightingStyleHits:new Map(),
  damagesPlayer:()=>false,onMeleeHit:vi.fn(),
 });
 const wall=()=>{
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.05).setTranslation(3,3,-4.6));
  sim.world.step();
 };
 return {attacker,foe,view,crowd,wall,events:crowd.soundEvents};
}

test.each(['brawl','nightstick','pistol whip'] as const)('%s posts 55 once from the NPC despite rejected damage',kind=>{
 const {attacker,foe,crowd,events}=fixture();
 const hitFrame=kind==='brawl'?5:kind==='nightstick'?11:7;
 if(kind==='pistol whip')Object.assign(attacker,{pistolWhip:{time:0,struck:false,duration:.65,crouched:false}});
 const step=(dt:number)=>{
  if(kind==='brawl')crowd.stepBrawl(attacker,foe,dt);
  else if(kind==='nightstick')crowd.stepNightstick(attacker,true,dt);
  else crowd.stepNpcPistolWhip(attacker,dt);
 };
 step((hitFrame-.5)/30);
 expect(events.events).toHaveLength(0);
 step(1/30);step(1/30);
 expect(events.events).toHaveLength(1);
 expect(events.events[0].source).toBe(attacker);
 attacker.actor.player.position.z+=1;
 const origin={x:3,y:5,z:3};
 expect(events.events[0]).toMatchObject({kind:'quiet',position:origin,level:55});
 expect(globalSoundLevel(events.events,'player',origin)).toBe(0);
 expect(globalSoundLevel(events.events,attacker,origin)).toBeCloseTo(54.99,4);
 expect(crowd.onMeleeHit).not.toHaveBeenCalled();
 expect(foe.health).toBe(100);
});

test('a scripted knife hit produces one quiet event alongside damage and impact audio',()=>{
 const {attacker,crowd,events}=fixture();
 Object.assign(attacker,{mission:true,weapon:{info:{fire:'melee',type:4,baseCombo:'KNIFE'},melee:{file:'knife',hits:[]}}});
 Object.assign(crowd,{damagesPlayer:()=>true,friendlyWithPlayer:()=>false});
 crowd.stepBrawl(attacker,undefined,.3);
 expect(sim.damageEvents).toMatchObject([{weapon:4,fight:{combo:'KNIFE'}}]);
 expect(crowd.onMeleeHit).toHaveBeenCalledOnce();
 expect(events.events).toHaveLength(1);
 expect(events.events[0].level).toBe(55);
});

for(const blocked of [true,false])test.each([
 ['UNARMED',5],['BBALLBAT',11],['PISTOL_WHIP',7],
] as const)(`%s checks CJ's guard once at contact (${blocked?'blocked':'rejected'})`,(combo,frame)=>{
 const {attacker,crowd,events}=fixture();
 const block=vi.fn(()=>blocked),impact=vi.fn();
 if(combo==='BBALLBAT')Object.assign(attacker,{copWeapon:'nightstick'});
 Object.assign(crowd,{tryPlayerMeleeBlock:block,onMeleeBlock:impact,damagesPlayer:()=>true,friendlyWithPlayer:()=>false});
 if(combo==='PISTOL_WHIP')Object.assign(attacker,{pistolWhip:{time:0,struck:false,duration:.65,crouched:false}});
 const step=(dt:number)=>{
  if(combo==='UNARMED')crowd.stepBrawl(attacker,undefined,dt);
  else if(combo==='BBALLBAT')crowd.stepNightstick(attacker,true,dt);
  else crowd.stepNpcPistolWhip(attacker,dt);
 };
 step((frame-.5)/30);
 expect(block).not.toHaveBeenCalled();
 step(1/30);step(1/30);
 expect(block.mock.calls).toEqual([[combo,0,attacker.actor.player.position]]);
 expect(impact).toHaveBeenCalledTimes(blocked?1:0);
 if(blocked)expect(impact).toHaveBeenCalledWith(attacker,expect.any(Object),combo,0,combo==='UNARMED'?0:combo==='BBALLBAT'?3:22);
 expect(sim.damageEvents).toHaveLength(blocked?0:1);
 expect(crowd.onMeleeHit).toHaveBeenCalledTimes(blocked?0:1);
 expect(events.events).toHaveLength(blocked?0:1);
});

test('a blocked opener still chains and checks the next move independently',()=>{
 const {attacker,crowd,events}=fixture();
 const block=vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
 crowd.tryPlayerMeleeBlock=block;
 crowd.stepBrawl(attacker,undefined,11/30);
 expect(events.events).toHaveLength(0);
 crowd.stepBrawl(attacker,undefined,9/30);
 expect(block.mock.calls).toEqual([['UNARMED',0,attacker.actor.player.position],['UNARMED',1,attacker.actor.player.position]]);
 expect(events.events).toHaveLength(1);
});

test.each(['wall','miss','getup'] as const)('no NPC hit or player miss noise on a %s at contact',reason=>{
 const {attacker,crowd,view,events,wall}=fixture();
 crowd.tryPlayerMeleeBlock=vi.fn(()=>true);
 crowd.stepBrawl(attacker,undefined,.1);
 expect(attacker.view.playMeleeReaction).toHaveBeenCalledOnce();
 if(reason==='wall')wall();
 if(reason==='miss')view.hitSpheres=()=>[];
 if(reason==='getup'){sim.knockdown=.25;view.reactionName='getup_front';}
 crowd.stepBrawl(attacker,undefined,.1);
 expect(crowd.tryPlayerMeleeBlock).not.toHaveBeenCalled();
 expect(events.events).toHaveLength(0);
});

test('a gun butt in range without sphere contact leaves the guard alone',()=>{
 const {attacker,crowd,view,events}=fixture();
 crowd.tryPlayerMeleeBlock=vi.fn(()=>true);
 Object.assign(attacker,{pistolWhip:{time:.2,struck:false,duration:.65,crouched:false}});
 view.hitSpheres=()=>[];
 crowd.stepNpcPistolWhip(attacker,.05);
 expect(crowd.tryPlayerMeleeBlock).not.toHaveBeenCalled();
 expect(events.events).toHaveLength(0);
});

test.each([
 ['CJ','contact'],['CJ','wall'],['CJ','empty pose'],['CJ','getup'],
 ['NPC','contact'],['NPC','wall'],['NPC','empty pose'],
] as const)('pistol whip damage against %s requires contact on frame seven (%s)',(victim,reason)=>{
 const {attacker,foe,crowd,view,events,wall}=fixture();
 const target=victim==='NPC'?foe:undefined,hit=reason==='contact';
 // A gun butt deals 10 before victim defence, even for a double-strength
 // attacker. CJ retains his 0.33 multiplier and the NPC has neutral defence.
 attacker.attackMult=2;
 Object.assign(attacker.actor.player,{crouched:!!target});
 Object.assign(foe,{proofs:{melee:false},armour:0,defendMult:1});
 const guard=vi.spyOn(crowd,'pedBlocked'),reaction=vi.fn(()=>({}));
 Object.assign(crowd,{damagesPlayer:()=>true,friendlyWithPlayer:()=>false,
  damageReaction:reaction,applyReaction:()=>false,damageResponse:()=>true});
 Object.assign(attacker,{pistolWhip:{time:0,struck:false,duration:.65,crouched:!!target,target}});
 const health=sim.player.health;
 crowd.stepNpcPistolWhip(attacker,6/30);
 expect([sim.player.health,foe.health]).toEqual([health,100]);
 if(reason==='wall')wall();
 if(reason==='empty pose')view.hitSpheres=()=>[];
 if(reason==='getup'){sim.knockdown=.25;view.reactionName='getup_front';}
 crowd.stepNpcPistolWhip(attacker,1/30);
 expect(sim.player.health).toBe(hit&&!target?Math.fround(health-3.3):health);
 expect(foe.health).toBe(hit&&target?90:100);
 expect(sim.damageEvents).toHaveLength(hit&&!target?1:0);
 if(hit&&!target)expect(sim.damageEvents[0]).toMatchObject({weapon:22,pistolWhip:true});
 expect(guard).toHaveBeenCalledTimes(hit&&target?1:0);
 expect(reaction).toHaveBeenCalledTimes(hit&&target?1:0);
 if(hit&&target){
  expect(guard).toHaveBeenCalledWith(foe,attacker,'PISTOL_WHIP',1,22);
  const {x,z}=attacker.actor.player.position;
  expect(reaction).toHaveBeenCalledWith(foe,22,10,{x,z},undefined,false,undefined,true,PED_PIECE.torso,0);
 }
 expect(crowd.onMeleeHit).toHaveBeenCalledTimes(hit?1:0);
 expect(events.events).toHaveLength(hit?1:0);
});

test.each(['bike','empty pose','wall','outside seat range','car'])('a gun butt uses the exposed rider pose and seat position (%s)',scenario=>{
 const {attacker,crowd,view,wall}=fixture();
 sim.playerCollider.setEnabled(false);sim.playerBody.setEnabled(false);
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(3,2.6,-4.2));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.3,.3,.5),body);
 sim.world.step();
 Object.assign(view,{inVehiclePose:true,headPosition:()=>({x:3,y:3.5,z:-4.2})});
 Object.assign(crowd,{playerRide:()=>({body,bike:scenario!=='car'}),
  playerSeatOrigin:()=>({x:3,y:scenario==='outside seat range'?4:4.2,z:2.9}),
  damagesPlayer:()=>true,friendlyWithPlayer:()=>false});
 const allowed=crowd.canNpcPistolWhip(attacker,undefined);
 expect(allowed).toBe(scenario!=='car'&&scenario!=='outside seat range');
 if(!allowed)return;
 Object.assign(attacker,{pistolWhip:{time:0,struck:false,duration:.65,crouched:false}});
 crowd.stepNpcPistolWhip(attacker,6/30);
 expect(sim.damageEvents).toHaveLength(0);
 if(scenario==='wall')wall();
 if(scenario==='empty pose')view.hitSpheres=()=>[];
 crowd.stepNpcPistolWhip(attacker,1/30);
 expect(sim.damageEvents).toHaveLength(scenario==='bike'?1:0);
 expect(view.update).not.toHaveBeenCalled();
});

test.each(['hit','gone','new occupant','other bike','missing pose','wall','closed car'])('a rider pistol whip retains its original target (%s)',mode=>{
 const {attacker,foe,crowd,wall,view}=fixture();
 // Leave CJ directly in reach, so a miss cannot pass by redirecting to him.
 const rider={kind:'seat',ped:{},pedType:24,body:foe.body,origin:{x:3,y:4.2,z:2.9}};
 Object.assign(view,{headPosition:()=>({x:3,y:3.5,z:-4.2})});
 const hit=vi.fn(()=>true),hitPlayer=vi.spyOn(sim,'damagePlayer');
 Object.assign(crowd,{damagesPlayer:()=>true,friendlyWithPlayer:()=>false,
  riderMeleeHead:()=>mode==='closed car'?undefined:{x:3,y:3.5,z:-4.2},
  riderMeleeContact:()=>({hit,hitSpheres:()=>mode==='missing pose'?[]:view.hitSpheres()})});
 expect(crowd.canNpcPistolWhip(attacker,undefined,rider)).toBe(mode!=='closed car');
 if(mode==='closed car')return;
 Object.assign(attacker,{weaponType:28,pistolWhip:{time:0,struck:false,duration:.65,crouched:false,rider}});
 crowd.stepNpcPistolWhip(attacker,6/30,rider);
 expect(hit).not.toHaveBeenCalled();
 if(mode==='wall')wall();
 const current=mode==='gone'?undefined:mode==='new occupant'?{...rider,ped:{}}:
  mode==='other bike'?{...rider,body:sim.playerBody}:rider;
 crowd.stepNpcPistolWhip(attacker,1/30,current);
 expect(hit).toHaveBeenCalledTimes(mode==='hit'?1:0);
 if(mode==='hit')expect(hit).toHaveBeenCalledWith(10,28);
 expect(hitPlayer).not.toHaveBeenCalled();
 expect(sim.damageEvents).toHaveLength(0);
});

test('a mounted touch lock suppresses a gun-butt swing at an unrelated walker',()=>{
 const {attacker,foe,crowd,view}=fixture();
 const feet=attacker.actor.player.position;
 Object.assign(view,{headPosition:()=>({x:3,y:3.5,z:-4.2})});
 crowd.playerPedScanner={entities:[foe]};
 expect(crowd.canPistolWhip(feet,0)).toBe(true);
 expect(crowd.canPistolWhip(feet,0,foe.collider.handle)).toBe(true);
 // Objects pass through the scanner, registered rider locks do not.
 expect(crowd.canPistolWhip(feet,0,77)).toBe(true);
 expect(crowd.canPistolWhip(feet,0,-1)).toBe(false);
 expect(crowd.canPistolWhip(feet,0,-27)).toBe(false);
});

test('a crouched pistol whip checks move 1 against CJ’s guard on contact',()=>{
 const {attacker,crowd,events}=fixture();
 const block=vi.fn(()=>true);
 Object.assign(crowd,{tryPlayerMeleeBlock:block,damagesPlayer:()=>true,friendlyWithPlayer:()=>false});
 Object.assign(attacker,{attackMult:2,pistolWhip:{time:0,struck:false,duration:.65,crouched:false}});
 crowd.stepNpcPistolWhip(attacker,6/30);
 expect(block).not.toHaveBeenCalled();
 Object.assign(attacker.actor.player,{crouched:true});
 crowd.stepNpcPistolWhip(attacker,1/30);
 expect(block.mock.calls).toEqual([['PISTOL_WHIP',1,attacker.actor.player.position]]);
 expect(sim.damageEvents).toHaveLength(0);
 expect(crowd.onMeleeHit).not.toHaveBeenCalled();
 expect(events.events).toHaveLength(0);
});

test('fists and a gun butt hitting another ped never consume CJ’s guard',()=>{
 const {attacker,foe,crowd,events}=fixture();
 crowd.tryPlayerMeleeBlock=vi.fn(()=>true);
 crowd.stepBrawl(attacker,foe,.2);
 Object.assign(attacker,{pistolWhip:{time:.2,struck:false,duration:.65,crouched:false,target:foe}});
 crowd.stepNpcPistolWhip(attacker,.05);
 expect(crowd.tryPlayerMeleeBlock).not.toHaveBeenCalled();
 expect(events.events).toHaveLength(2);
});

test('the gun butt also needs clear contact with the other ped on frame seven',()=>{
 const {attacker,foe,crowd,wall,events}=fixture();
 Object.assign(attacker,{pistolWhip:{time:.2,struck:false,duration:.65,crouched:true,target:foe}});
 wall();
 crowd.stepNpcPistolWhip(attacker,.05);
 expect(events.events).toHaveLength(0);
});

test('a scripted DestroyCar blow damages the car without an NPC quiet event',()=>{
 const {attacker,foe,crowd,events}=fixture();
 const car=Object.assign(Object.create(WorldCar.prototype),{assets:{vehicle:{type:'car'},collision:{bounds:{center:[0,0,0],radius:1}}},car:{body:foe.body},health:1000,fightHit:vi.fn()});
 crowd.tryPlayerMeleeBlock=vi.fn(()=>true);
 Object.assign(attacker,{vehicleScanner:{entities:[car]}});
 crowd.stepCarBrawl(attacker,{car},foe.actor.player.position,.2);
 expect(crowd.tryPlayerMeleeBlock).not.toHaveBeenCalled();
 expect(car.fightHit).toHaveBeenCalledOnce();
 expect(crowd.onMeleeHit).toHaveBeenCalledOnce();
 expect(events.events).toHaveLength(0);
});
