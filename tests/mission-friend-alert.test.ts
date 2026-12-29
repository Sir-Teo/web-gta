import {expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Ray,Vector3} from 'three';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {NativeAcquaintance,ACQUAINTANCE_HATE,ACQUAINTANCE_RESPECT,ACQUAINTANCE_LIKE} from '../src/ped/nativeAcquaintance';
import {missionDecisionTemplate} from '../src/ped/missionDecisions';
import {EVENT} from '../src/ped/nativeDecisionMaker';
import {NativePedScanner} from '../src/ped/nativePedScanner';

// RIOT2 sets MISSION2 to respect itself and hate MISSION1, then sets 074E to 8 m and six friends.
function scene(){
 const guard=(x:number,type=25)=>{
  const acquaintance=new NativeAcquaintance();
  acquaintance.set(ACQUAINTANCE_RESPECT,1<<25);
  acquaintance.set(ACQUAINTANCE_HATE,1<<24);
  return {actor:{player:{position:{x,y:0,z:0},heading:0}},health:100,onFire:0,mission:true,scriptPedType:type,
   acquaintance,ranges:{informFriends:8,informFriendLimit:6},retaliate:0,down:0,flee:0,pedScanner:{entities:[] as unknown[]}};
 };
 const enemy=guard(-2,24),sender=guard(0),friends=Array.from({length:10},(_,i)=>guard(1+i*.5));
 sender.pedScanner.entities=[enemy,...friends];
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[sender,enemy,...friends],gameTimeMs:()=>1000,seesForAcquaintance:()=>true,
  scriptDecisionMaker:()=>missionDecisionTemplate('m_norm.ped'),damageRandom:{next:()=>0},
 });
 const scan=()=>crowd.scanMissionEnemies(sender,.1);
 const deliver=(ms:number)=>{crowd.gameTimeMs=()=>ms;crowd.deliverFriendAlerts();};
 return {crowd,enemy,sender,friends,scan,deliver};
}

test('VCRASH1 guards measure the 40 m limit to the target eye on the pueblo roof',()=>{
 // Patrol l87 (Android l95) turns at +2470 on nw_bit_10. The roof is des_pueblo09.
 const q={x:-1295.20764,y:85.97890,z:-2506.54834},t={x:-1300.99033,y:92.61719,z:-2545.54694};
 const guard={actor:{player:{position:q}},scriptPedType:24,ranges:{sense:70}};
 const player={position:t,crouched:false},body={isEnabled:()=>true};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player,playerCollider:body,playerBody:body,world:{castRay:()=>null}},
 });
 const heading=Math.atan2(-1310.58423-q.x,-2517.54297-q.z),distance=Math.hypot(t.x-q.x,t.z-q.z);
 expect(distance).toBeCloseTo(39.425,3);
 // Standing 40.111 m, ducking 39.939 m.
 expect(crowd.seesForAcquaintance(guard,heading,distance)).toBe(false);
 player.crouched=true;
 expect(crowd.seesForAcquaintance(guard,heading,distance)).toBe(true);
 expect(crowd.seesForAcquaintance(guard,heading+Math.PI,distance)).toBe(false);
});

test('VCRASH1 guards see the driver of the spare Maverick through the pueblo openings',()=>{
 // l75 at heading 10.304. The aircraft centre and driver are on opposite sides
 // of the sight line past two des_pueblo10 faces during l85's patrol.
 const t={x:-1343.21973,y:87.30851,z:-2538.33667},seat={x:-1343.96112,y:2539.85261,z:87.21964};
 const walls=[
  [new Vector3(-1321.0625,2539.1796875,86.65625),new Vector3(-1321.0625,2543.609375,89.1640625),new Vector3(-1321.0625,2544.28125,86.65625)],
  [new Vector3(-1319.7578125,2538.828125,87.3828125),new Vector3(-1319.7578125,2539.1796875,88.4140625),new Vector3(-1319.7578125,2538.828125,88.4140625)],
 ];
 type Point={x:number;y:number;z:number};
 const native=(p:Point)=>new Vector3(p.x,-p.z,p.y);
 const world={castRay:({origin,dir}:{origin:Point;dir:Point},length:number)=>{
  const ray=new Ray(native(origin),native(dir)),hit=new Vector3();
  return walls.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)&&hit.distanceTo(ray.origin)<=length);
 }};
 const body={isEnabled:()=>false},q={x:-1311.56472,y:86.7421875,z:-2545.87036};
 const guard={actor:{player:{position:q}},scriptPedType:24,ranges:{sense:70}};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player:{position:t,crouched:false},playerCollider:body,playerBody:body,world},playerSeatOrigin:()=>seat,
 });
 const sees=()=>crowd.seesForAcquaintance(guard,Math.PI/2,Math.hypot(t.x-q.x,t.z-q.z));
 expect(sees()).toBe(true); // +2059 to +2076
 q.x=-1312.43757;q.z=-2538.56831;
 expect(sees()).toBe(false); // +2076 to +2093
});

test('Black Project guards see through the gate mesh until a solid object blocks it',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  // MAF4 patrol l114 (Android l122) returns east toward +5049. The
  // intervening face of a51_gatecon_a uses TRANSPARENT_CLOTH, surface 66.
  const gate=world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array([
   204.9765625,20.8671875,-1808.265625,204.9765625,17.6640625,-1804.484375,204.9765625,16.6640625,-1804.484375,
  ]),new Uint32Array([0,1,2])));
  const q={x:191.535,y:16.640625,z:-1809.588},t={x:207,y:16.640625,z:-1805};
  const guard={actor:{player:{position:q}},scriptPedType:24,ranges:{sense:30}};
  const body={isEnabled:()=>true};
  let transparent=true;
  const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
   sim:{player:{position:t,crouched:false},playerCollider:body,playerBody:body,world},
   isSeeThrough:(hit:RAPIER.RayColliderIntersection)=>transparent&&hit.collider.handle===gate.handle,
   armedMoveObstacle:(c:RAPIER.Collider,objects:boolean)=>c.handle===gate.handle||objects,
  });
  const heading=Math.atan2(q.x-131.24,q.z+1811.194);
  const sees=()=>crowd.seesForAcquaintance(guard,heading,Math.hypot(t.x-q.x,t.z-q.z));
  world.step();
  expect(sees()).toBe(true);
  transparent=false;
  expect(sees()).toBe(false);
  transparent=true;
  const object=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(206,18.3,-1805.3));
  world.createCollider(RAPIER.ColliderDesc.cuboid(.1,1,1),object);
  world.step();
  expect(sees()).toBe(false);
 }finally{world.free();}
});

test.each([
 {distance:10.3,ticks:1,seen:true},
 {distance:10.3,ticks:17,seen:false},
 {distance:39.997,ticks:1,seen:false}, // Eye height puts CJ beyond the 40 m sphere.
 {distance:-9,ticks:1,seen:false},
])('HEIST2 checks the live target at $distance m on tick $ticks',({distance,ticks,seen})=>{
 // Dam and Blast, first patrol after the cutscene. Guard l163 (Android l172)
 // gets a 10 m sense range, m_steal and a 30 m friend alert radius.
 const q={x:-826.372925,y:6.0692,z:-1946.9884},goal={x:-823.3667,z:-1933.53992};
 const heading=Math.atan2(goal.x-q.x,goal.z-q.z),acquaintance=new NativeAcquaintance();
 acquaintance.set(ACQUAINTANCE_HATE,1);
 const at=(d:number)=>({x:q.x+Math.sin(heading)*d,y:q.y,z:q.z+Math.cos(heading)*d});
 const player={position:at(9.9),health:100,crouched:false},body={isEnabled:()=>true};
 const scanner=new NativePedScanner<'guard'|'player'>();
 const guard={actor:{player:{position:q,heading}},goTo:goal,mission:true,scriptPedType:24,health:100,
  ranges:{sense:10,informFriends:30,informFriendLimit:10},acquaintance,pedScanner:scanner};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player,playerCollider:body,playerBody:body,world:{castRay:()=>null}},
  scriptDecisionMaker:()=>missionDecisionTemplate('m_steal.ped'),
 });
 const tick=()=>scanner.tick('guard',true,false,guard.ranges.sense,['player'] as const,who=>{
  const p=who==='guard'?q:player.position;
  return {position:{x:p.x,y:-p.z,z:p.y+1},dead:false};
 });
 tick();
 expect(scanner.entities).toEqual(['player']);
 player.position=at(distance);
 for(let i=0;i<ticks;i++)tick();
 expect(scanner.entities).toEqual(ticks===17?[]:['player']);
 crowd.scanMissionEnemies(guard,.1);
 if(seen)expect(guard).toMatchObject({highestEvent:{type:EVENT.acquaintancePedHate}});
 else expect(guard).not.toHaveProperty('highestEvent');
});

test('a threat reaches only the first six respected friends after the delay and does not spread again',()=>{
 const {sender,enemy,friends,scan,deliver}=scene();
 friends[0].pedScanner.entities=[friends[9]];
 scan();
 expect(sender.retaliate).toBeGreaterThan(0);
 deliver(1300);expect(friends.every(p=>!p.retaliate)).toBe(true);
 deliver(1301);
 for(const p of friends.slice(0,6)){
  expect(p.retaliate).toBeGreaterThan(0);
  expect(p).toMatchObject({event:{type:EVENT.acquaintancePedHate},highestEvent:{type:EVENT.acquaintancePedHate}});
  expect((p as any).foe).toBe(enemy);
 }
 deliver(2200);
 expect(friends.slice(6).every(p=>!p.retaliate)).toBe(true);
});

test('a burning observer cannot raise an acquaintance alert, but a burning enemy is still visible',()=>{
 const {sender,enemy,friends,scan,deliver}=scene();
 sender.onFire=2;scan();deliver(1600);
 expect(sender.retaliate).toBe(0);
 expect(sender).not.toHaveProperty('highestEvent');
 expect(friends.every(p=>!p.retaliate)).toBe(true);
 sender.onFire=0;enemy.onFire=2;scan();deliver(2200);
 expect(sender.retaliate).toBeGreaterThan(0);
 expect(friends[0].retaliate).toBeGreaterThan(0);
});

test('a copied acquaintance alert checks the recipient for fire at delivery',()=>{
 const {friends,scan,deliver}=scene();
 friends[1].onFire=2;
 scan();
 friends[0].onFire=2;friends[1].onFire=0;
 deliver(1800);
 expect(friends[0]).not.toHaveProperty('highestEvent');
 expect(friends[0].retaliate).toBe(0);
 expect(friends[1]).toMatchObject({highestEvent:{type:EVENT.acquaintancePedHate}});
 expect(friends[1].retaliate).toBeGreaterThan(0);
});

test('alerts use the full 3D radius and respect mask and keep a copied source after the sender leaves',()=>{
 const {sender,crowd,friends,scan,deliver}=scene();
 sender.ranges.informFriendLimit=1;
 friends[0].actor.player.position.y=8;
 friends[1].actor.player.position.x=8;
 friends[2].scriptPedType=26;sender.acquaintance.set(ACQUAINTANCE_LIKE,1<<26);
 scan();crowd.people.shift();deliver(1900);
 expect(friends.filter(p=>p.retaliate)).toEqual([friends[3]]);
});

test('the eight-slot queue drops duplicates, lost recipients and dead threats',()=>{
 const {sender,crowd,friends,enemy,scan,deliver}=scene();
 sender.ranges.informFriendLimit=12;
 scan();sender.retaliate=0;sender.ranges.informFriendLimit=3;crowd.scanMissionEnemies(sender,4);
 crowd.people.splice(crowd.people.indexOf(friends[0]),1);
 deliver(1800);
 expect(friends.filter(p=>p.retaliate)).toEqual(friends.slice(1,8));
 const other=scene();other.scan();other.enemy.health=0;other.deliver(1800);
 expect(other.friends.every(p=>!p.retaliate)).toBe(true);
 expect(enemy.retaliate).toBe(0);
});

test('a guard can alert friends while keeping an order only when scanning is enabled for it',()=>{
 for(const duringScriptTask of [false,true]){
  const {sender,friends,scan,deliver}=scene();
  const order={kind:'standStill',remaining:20};
  Object.assign(sender,{order,threatScanner:{onFoot:false,inCar:false,duringScriptTask}});
  scan();deliver(2000);
  expect(sender).toMatchObject({order,retaliate:0});
  expect(friends[0].retaliate>0).toBe(duringScriptTask);
 }
});

test('a pending alert for the same recipient is skipped without spending the next limit',()=>{
 const {crowd,sender,friends,scan,deliver}=scene();
 sender.ranges.informFriendLimit=1;
 scan();sender.retaliate=0;crowd.scanMissionEnemies(sender,4);
 deliver(1900);
 expect(friends.filter(p=>p.retaliate)).toEqual(friends.slice(0,2));
});

test('no alert without a task 1700 row or with a zero limit',()=>{
 for(const noRow of [true,false]){
  const {crowd,sender,friends,scan,deliver}=scene();
  if(noRow){
   const dm=new Map(missionDecisionTemplate('m_norm.ped')!);
   dm.set(36,dm.get(36)!.filter(c=>c.task!==1700));crowd.scriptDecisionMaker=()=>dm;
  }else sender.ranges.informFriendLimit=0;
  scan();deliver(2000);
  expect(sender.retaliate).toBeGreaterThan(0);
  expect(friends.every(p=>!p.retaliate)).toBe(true);
 }
});

test('a second sighting during a fight requires a nearby friend in the first scanner slots',()=>{
 const {crowd,enemy,sender,friends,scan,deliver}=scene();
 sender.ranges.informFriendLimit=1;
 scan();deliver(1800);
 const first=(sender as any).killResponse;
 sender.pedScanner.entities=[enemy,friends[1]];
 crowd.scanMissionEnemies(sender,4);deliver(2800);
 expect(friends[1].retaliate).toBe(0);
 sender.pedScanner.entities=[friends[1],enemy];
 crowd.scanMissionEnemies(sender,4);deliver(3800);
 expect(friends[1].retaliate).toBeGreaterThan(0);
 expect((sender as any).killResponse).toBe(first);
});

test('unassigned guards use normal responses, an empty custom table stays empty',()=>{
 const {crowd,sender,friends,scan,deliver}=scene();
 crowd.scriptDecisionMaker=(slot:number)=>slot===10?new Map():undefined;
 Object.assign(sender,{decisionMaker:-1});
 Object.assign(friends[0],{decisionMaker:-1});
 Object.assign(friends[1],{decisionMaker:10});
 Object.assign(friends[2],{decisionMaker:-1,order:{kind:'standStill',remaining:5}});
 scan();deliver(1900);
 expect(friends[0].retaliate).toBeGreaterThan(0);
 for(const p of friends.slice(1,3))expect(p).toMatchObject({retaliate:0,highestEvent:{type:36}});
});

test('074E uses the normal mission response for a model default but honours an explicitly assigned slot',()=>{
 const {sender,friends,crowd,scan,deliver}=scene();
 crowd.scriptDecisionMaker=()=>undefined;
 Object.assign(sender,{decisionMaker:3});
 Object.assign(friends[0],{decisionMaker:3});
 Object.assign(friends[1],{decisionMaker:3,assignedDecisionMaker:true});
 scan();deliver(1900);
 expect(sender.retaliate).toBeGreaterThan(0);
 expect(friends[0].retaliate).toBeGreaterThan(0);
 expect(friends[1].retaliate).toBe(0);
});

test('a friend firing during the delay does not send an unassigned guard fleeing before the alert arrives',()=>{
 const {crowd,sender,friends,scan,deliver,enemy}=scene();
 const guard=friends[0];
 crowd.scriptDecisionMaker=()=>undefined;
 Object.assign(sender,{decisionMaker:-1});
 Object.assign(guard,{decisionMaker:-1});
 crowd.damageRandom.next=()=>32767;
 scan();deliver(1400);
 expect(crowd.shotFiredResponse(guard,sender)).toBe(true);
 expect(guard.flee).toBe(0);
 deliver(1799);expect(guard.retaliate).toBe(0);
 deliver(1800);
 expect((guard as any).foe).toBe(enemy);
});

test('releasing and re-adopting a guard removes the old decision assignment',()=>{
 const {crowd,sender}=scene();
 crowd.scriptDecisionMaker=()=>undefined;
 crowd.pedModelStats=()=>({decisionMaker:3});
 Object.assign(sender,{decisionMaker:3,assignedDecisionMaker:true});
 expect(crowd.threatDecisionMaker(sender)).toBeUndefined();
 crowd.releaseScripted(sender,true);
 expect(crowd.threatDecisionMaker(sender)).toBeUndefined();
 crowd.adoptForScript(sender);
 expect(crowd.threatDecisionMaker(sender)).toBe(missionDecisionTemplate('m_norm.ped'));
});

test('an unassigned recipient can hear the sender and act without being configured to send alerts',()=>{
 const {crowd,sender,friends,scan,deliver,enemy}=scene();
 crowd.scriptDecisionMaker=()=>undefined;
 const guard=friends[0];
 Object.assign(guard,{decisionMaker:-1,ranges:{sense:30}});
 scan();
 expect(crowd.shotFiredResponse(guard,sender)).toBe(true);
 deliver(1800);
 expect((guard as any).foe).toBe(enemy);
 expect(guard.retaliate).toBeGreaterThan(0);
});

function aimScene(){
 const {crowd,sender,friends,deliver}=scene();
 const [near,turned,outside,relay]=friends;
 const player={position:{x:0,y:0,z:6},health:100};
 Object.assign(crowd,{sim:{player},friendlyWithPlayer:()=>false});
 for(const [handle,guard] of [sender,...friends].entries()){
  guard.acquaintance.setAs(ACQUAINTANCE_HATE,1);
  Object.assign(guard,{collider:{handle},decisionMaker:-1});
 }
 sender.pedScanner.entities=[near,turned,outside];
 near.pedScanner.entities=[relay];
 return {crowd,sender,near,turned,outside,relay,deliver,aim:()=>crowd.gunAimedAt(0,player.position)};
}

test('a guard joining CJ’s group cannot raise an acquaintance alert against him before the follow task starts',()=>{
 const {crowd,sender,near,deliver}=aimScene();
 sender.pedScanner.entities.unshift('player');
 crowd.inPlayerGroup=(p:unknown)=>p===sender;
 crowd.scanMissionEnemies(sender,.1);deliver(1800);
 expect(sender).not.toHaveProperty('highestEvent');
 expect(near).not.toHaveProperty('highestEvent');
 crowd.inPlayerGroup=()=>false;
 crowd.scanMissionEnemies(sender,4);deliver(2700);
 expect(sender).toMatchObject({highestEvent:{type:EVENT.acquaintancePedHate}});
 expect(near).toMatchObject({highestEvent:{type:EVENT.acquaintancePedHate}});
});

test('a copied sighting rechecks membership in the source’s group at delivery',()=>{
 const {crowd,sender,near,turned,deliver}=aimScene();
 sender.pedScanner.entities.unshift('player');
 crowd.inPlayerGroup=(p:unknown)=>p===turned;
 crowd.scanMissionEnemies(sender,.1);
 crowd.inPlayerGroup=(p:unknown)=>p===near;
 deliver(1800);
 expect(near).not.toHaveProperty('highestEvent');
 expect(turned).toMatchObject({highestEvent:{type:EVENT.acquaintancePedHate}});
});

test('a guard rejects a copied sighting of another player group member',()=>{
 const {crowd,enemy,friends,scan,deliver}=scene();
 scan();
 crowd.inPlayerGroup=(p:unknown)=>p===friends[0]||p===enemy;
 deliver(1800);
 expect(friends[0]).not.toHaveProperty('highestEvent');
 expect(friends[1]).toMatchObject({highestEvent:{type:EVENT.acquaintancePedHate}});
});

test('the group exemption for damage by the player still permits a copied damage event',()=>{
 const {crowd,near,hit,deliver}=damageScene();
 hit();crowd.inPlayerGroup=(p:unknown)=>p===near;
 deliver(1800);
 expect(near).toMatchObject({highestEvent:{type:EVENT.damage}});
});

test('a copied gun aim checks the friend’s own sight at delivery and never relays twice',()=>{
 const {sender,near,turned,outside,relay,deliver,aim}=aimScene();
 aim();aim();
 expect(sender).toMatchObject({event:{type:EVENT.gunAimedAt}});
 deliver(1300);
 expect(near.retaliate).toBe(0);
 turned.actor.player.heading=Math.PI;
 outside.actor.player.position.x=20;
 deliver(1301);
 expect(near).toMatchObject({event:{type:EVENT.gunAimedAt},highestEvent:{type:EVENT.gunAimedAt}});
 expect(near.retaliate).toBeGreaterThan(0);
 deliver(2500);
 for(const p of [turned,outside,relay])expect(p).not.toHaveProperty('highestEvent');
});

test('a gun aim and an enemy sighting can both reach the same guard, even with a cleared response',()=>{
 const {crowd,sender,near,deliver,aim}=aimScene();
 Object.assign(near,{decisionMaker:10});
 crowd.scriptDecisionMaker=(slot:number)=>slot===10?new Map():undefined;
 aim();aim();
 expect(sender.retaliate).toBeGreaterThan(0);
 crowd.informFriends(sender,undefined,false);
 expect(crowd.friendAlerts.filter((a:any)=>a.recipient===near)).toHaveLength(2);
 deliver(1301);
 expect(near).toMatchObject({retaliate:0,highestEvent:{type:EVENT.gunAimedAt}});
});

test('clearing the aimed-gun row suppresses the warning as well as the primary response',()=>{
 const {crowd,sender,near,deliver,aim}=aimScene();
 const dm=new Map(missionDecisionTemplate('m_norm.ped')!);
 dm.delete(EVENT.gunAimedAt);crowd.scriptDecisionMaker=()=>dm;
 aim();deliver(2000);
 expect(sender).toMatchObject({retaliate:0,highestEvent:{type:EVENT.gunAimedAt}});
 expect(near).not.toHaveProperty('highestEvent');
});

function damageScene(){
 const {crowd,sender,enemy,friends,deliver}=scene();
 const [near,relay]=friends;
 const player={position:{x:0,y:0,z:-60},health:100};
 const reactions:unknown[]=[];
 Object.assign(crowd,{sim:{player},damageReaction:()=>({}),applyReaction:(p:unknown)=>{reactions.push(p);return true;}});
 for(const [handle,p] of [sender,enemy,...friends].entries()){
  Object.assign(p,{collider:{handle},defendMult:1,decisionMaker:-1});
  p.acquaintance.setAs(ACQUAINTANCE_HATE,1);
 }
 sender.pedScanner.entities=[near];
 near.pedScanner.entities=[relay];
 const hit=(weapon=22,sourcePed?:typeof enemy)=>sourcePed
  ?crowd.applyNpcBullet(sender,5,weapon,{x:1,z:0},sender.actor.player.position,3,sourcePed)
  :crowd.damageCollider(0,5,{x:1,z:0},'bullet',{weapon,piece:3,byPlayer:true});
 return {crowd,sender,enemy,near,relay,deliver,hit,reactions};
}

test('a guard hears about a hit without being hit or needing sight of the shooter',()=>{
 const {sender,near,relay,deliver,hit,reactions}=damageScene();
 Object.assign(near,{armour:100});
 hit();deliver(1300);
 expect(sender).toMatchObject({health:95,retaliate:10});
 expect(near.retaliate).toBe(0);
 deliver(1301);deliver(2300);
 expect(near).toMatchObject({highestEvent:{type:9},event:{type:9},retaliate:10,health:100,armour:100});
 expect(near).not.toHaveProperty('lastDamagedBy');
 expect(near).not.toHaveProperty('lastWeaponDamage');
 expect(reactions).toEqual([sender]);
 expect(relay).not.toHaveProperty('highestEvent');
});

test('a silenced round still hurts the target but cannot notify a friend',()=>{
 const {sender,near,deliver,hit}=damageScene();
 hit(23);deliver(2000);
 expect(sender).toMatchObject({health:95,highestEvent:{type:9}});
 expect(near).not.toHaveProperty('highestEvent');
});

test('a damage alert keeps the actual attacker and rechecks the friend’s protections on delivery',()=>{
 const {crowd,enemy,sender,near,deliver,hit}=damageScene();
 hit(22,enemy);crowd.people.splice(crowd.people.indexOf(sender),1);
 deliver(2000);
 expect((near as any).foe).toBe(enemy);
 for(const protection of [{bulletProofVest:true},{proofs:{bullet:true}},{onlyDamagedByPlayer:true}]){
  const s=damageScene();
  s.hit(22,s.enemy);Object.assign(s.near,protection);s.deliver(2000);
  expect(s.near).not.toHaveProperty('highestEvent');
 }
});

test('an invalidated damage source is never replaced with the player',()=>{
 const {crowd,enemy,near,deliver,hit}=damageScene();
 hit(22,enemy);crowd.people.splice(crowd.people.indexOf(enemy),1);
 deliver(2000);
 expect(near).not.toHaveProperty('highestEvent');
});

test('a friend with a cleared damage response records the alert without reacting',()=>{
 const {crowd,near,hit,deliver}=damageScene();
 hit();
 Object.assign(near,{decisionMaker:10});
 crowd.scriptDecisionMaker=(slot:number)=>slot===10?new Map():undefined;
 deliver(2000);
 expect(near).toMatchObject({highestEvent:{type:9},retaliate:0});
 expect(near).not.toHaveProperty('event');
});

test('a second report of the same hit does not refresh an ongoing damage response',()=>{
 const {near,hit,deliver}=damageScene();
 hit();deliver(1301);
 expect(near.retaliate).toBeGreaterThan(0);
 near.retaliate=2;
 hit();deliver(1700);
 expect(near.retaliate).toBe(2);
});

// MANSIO1 +1373/+1407 give MISSION3 a FleeAnyMeans response to both
// MISSION1 (hate) and MISSION2 (dislike). The second group is not an ally.
for(const [type,event] of [[24,36],[25,37],[26,0]] as const)test('MANSIO1 civilian sees ped type '+type,()=>{
 const {crowd,sender,enemy,scan}=scene();
 sender.scriptPedType=26;enemy.scriptPedType=type;
 sender.acquaintance.set(3,1<<25);
 sender.pedScanner.entities=[enemy];
 const choices=[{task:927,chances:[0,100,0,0],inVehicle:false,onFoot:true}];
 crowd.scriptDecisionMaker=()=>new Map([[36,choices],[37,choices]]);
 scan();
 expect(crowd.isRespondingToEvent(sender,-1)).toBe(!!event);
 if(event){
  expect(crowd.isRespondingToEvent(sender,event)).toBe(true);
  expect(sender).toMatchObject({highestEvent:{type:event},flee:1000,fleePlayer:{safe:60,scream:true}});
  expect((sender as any).fleePlayer.shooting.source).toBe(enemy);
 }else expect(sender.flee).toBe(0);
});

test('a glance follows the disliked actor for two seconds without replacing its main response',()=>{
 const {crowd,sender,enemy,scan}=scene();
 crowd.clock=3;
 enemy.scriptPedType=26;
 sender.acquaintance.set(3,1<<26);
 sender.pedScanner.entities=[enemy];
 Object.assign(enemy,{view:{headPosition:()=>enemy.actor.player.position}});
 crowd.scriptDecisionMaker=()=>new Map([[37,[300,927].map(task=>({task,chances:[0,100,0,0],inVehicle:false,onFoot:true}))]]);
 scan();
 expect(sender).toMatchObject({highestEvent:{type:37},flee:1000,look:{endTime:5000,blendMs:500}});
 const look=(sender as any).trackedLook;
 enemy.actor.player.position.x=5;
 expect(look.position().x).toBe(5);
 crowd.people=[sender];
 expect(look.position()).toBeUndefined();
});

// MANSIO1 +1373/+1407 and +1563 let civilians flee from CJ. Guards use
// +1332 to glance at a nearby runner when the threat moves over a metre.
for(const [relation,event] of [[4,36],[3,37]] as const)test('a civilian fleeing CJ on event '+event+' can alert a guard to the panic',()=>{
 const {crowd,sender,near}=aimScene();
 sender.scriptPedType=26;
 sender.acquaintance.setAs(relation,1);
 sender.pedScanner.entities=['player'];
 Object.assign(near,{decisionMaker:10,view:{inVehiclePose:false}});
 Object.assign(crowd,{people:[sender,near],clock:1,pendingPanic:new Set()});
 crowd.scriptDecisionMaker=(slot:number)=>slot===10
  ?new Map([[65,[{task:300,chances:[10,10,10,10],inVehicle:false,onFoot:true}]]])
  :new Map([[event,[{task:927,chances:[0,100,0,0],inVehicle:false,onFoot:true}]]]);
 crowd.scanMissionEnemies(sender,4);
 expect(crowd.isRespondingToEvent(sender,event)).toBe(true);
 const flee=(sender as any).fleePlayer;
 const move=(x:number)=>{
  crowd.sim.player.position.x=x;
  crowd.stepTrackedFlee(sender,flee,flee.tracked,1);
  crowd.deliverSeenPanickedPeds();
 };
 move(1);
 expect(near).not.toHaveProperty('highestEvent');
 move(1.5);
 expect(near).toMatchObject({highestEvent:{type:EVENT.seenPanickedPed},look:{endTime:3000}});
 expect((near as any).lookTarget).toBe(sender);
 expect(crowd.isRespondingToEvent(near,EVENT.seenPanickedPed)).toBe(false);
});
