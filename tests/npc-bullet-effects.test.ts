import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {WorldFx} from '../src/simulation/fx/WorldFx';
import {NativeCharacter} from '../src/render/NativeCharacter';

beforeAll(async()=>RAPIER.init());
function fixture(){
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,-5)),collider=sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body),order:string[]=[],blood=vi.fn(),surface=vi.fn();sim.world.step();
 const ped={id:3,health:100,defendMult:1,noCriticalHits:true,pedType:'CIVMALE',body,collider,actor:{player:{position:{x:0,y:0,z:-5},heading:0}},view:{reactionPlayedOut:false,reactionName:'ko_shot_front',hasReaction:()=>false}} as any;
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people:[ped],hitPiece:()=>3,applyReaction:vi.fn(),damageReaction:vi.fn(()=>({})),onKill:vi.fn()}),weapons=new WeaponSystem(sim,()=>crowd,()=>undefined);
 weapons.fx={ready:true,gunshot(){},areaEffect(){},explosion(){},bulletHit(hit,amount){order.push(hit.ped?'blood':'surface');WorldFx.prototype.bulletHit.call({effects:{blood,bulletImpact:surface},collisionSources:()=>undefined} as any,hit,amount);}};
 weapons.onBulletHit=()=>order.push('audio');const object=vi.fn(()=>order.push('object'));weapons.onObjectShot=object;
 const playerImpact=vi.fn(),crime=vi.fn(),practice=vi.fn();weapons.onPlayerBulletImpact=playerImpact;weapons.onCrime=crime;weapons.onHit=practice;
 const point={x:0,y:1,z:-4.8},direction={x:0,y:0,z:-1},hit=(piece=3,target=collider)=>({collider:target,pedPiece:piece,timeOfImpact:4.8,normal:{x:0,y:0,z:1},featureType:RAPIER.FeatureType.Face,featureId:0});
 return {sim,body,collider,ped,crowd,weapons,point,direction,hit,order,blood,surface,object,playerImpact,crime,practice,dispose:()=>{weapons.dispose();sim.dispose();}};
}
test.each([{piece:3,health:100,weapon:22,count:8},{piece:9,health:100,weapon:22,count:16},{piece:9,health:1,weapon:22,count:32},{piece:3,health:100,weapon:25,count:4},{piece:9,health:0,weapon:22,count:32}])('NPC impacts use native piece and post-damage health (%j)',c=>{
 const f=fixture();try{
  f.ped.health=c.health;const finish=f.weapons.prepareNpcBulletImpact(f.hit(c.piece),f.point,c.weapon,f.direction);expect(f.order).toEqual(['audio']);
  f.order.push('damage');const accepted=f.crowd.npcBulletHit(f.collider.handle,10,c.weapon,{x:0,z:-1},f.point as any,c.piece);finish?.(accepted);
  expect(f.blood).toHaveBeenCalledOnce();expect(f.blood.mock.calls[0][2]).toBe(c.count);expect(f.order).toEqual(['audio','damage','blood']);expect(f.object).not.toHaveBeenCalled();expect(f.playerImpact).not.toHaveBeenCalled();expect(f.crime).not.toHaveBeenCalled();expect(f.practice).not.toHaveBeenCalled();
  expect(f.crowd.onKill).toHaveBeenCalledTimes(c.health===1?1:0);
 }finally{f.dispose();}
});
test('a same-type NPC corpse exclusion stays rejected rather than using the legacy corpse FX exception',()=>{
 const f=fixture();try{f.ped.health=0;f.ped.scriptPedType=6;
  const finish=f.weapons.prepareNpcBulletImpact(f.hit(9),f.point,22,f.direction);
  const accepted=(f.crowd as any).applyNpcBullet(f.ped,10,22,{x:0,z:-1},f.point,9,{pedType:'COP'});
  expect(accepted).toBe(false);finish?.(accepted);expect(f.blood).not.toHaveBeenCalled();expect(f.crowd.onKill).not.toHaveBeenCalled();
 }finally{f.dispose();}
});
test.each(['bullet proof','vest','only player'])('rejected NPC damage emits no blood (%s)',kind=>{
 const f=fixture();try{if(kind==='bullet proof')f.ped.proofs={bullet:true};if(kind==='vest')f.ped.bulletProofVest=true;if(kind==='only player')f.ped.onlyDamagedByPlayer=true;
  const finish=f.weapons.prepareNpcBulletImpact(f.hit(),f.point,22,f.direction);const accepted=f.crowd.npcBulletHit(f.collider.handle,10,22,{x:0,z:-1},f.point as any,3);expect(accepted).toBe(false);finish?.(accepted);expect(f.ped.health).toBe(100);expect(f.blood).not.toHaveBeenCalled();expect(f.surface).not.toHaveBeenCalled();expect(f.object).not.toHaveBeenCalled();
 }finally{f.dispose();}
});
test.each([{health:100,proof:false,count:16},{health:1,proof:false,count:32},{health:100,proof:true,count:0}])('incoming NPC effects recognize CJ and his accepted damage (%j)',c=>{
 const f=fixture();try{f.sim.player.health=c.health;f.sim.player.armour=0;f.sim.playerProofs=c.proof?{bullet:true,fire:false,explosion:false,collision:false,melee:false}:undefined;
  const finish=f.weapons.prepareNpcBulletImpact(f.hit(9,f.sim.playerCollider),f.point,22,f.direction),accepted=f.sim.damagePlayer(25,false,{weapon:22,piece:9});finish?.(accepted);
  if(c.count)expect(f.blood.mock.calls[0][2]).toBe(c.count);else expect(f.blood).not.toHaveBeenCalled();expect(f.playerImpact).not.toHaveBeenCalled();expect(f.crime).not.toHaveBeenCalled();
 }finally{f.dispose();}
});
test.each([false,true])('NPC object damage waits until physical hit routing finishes, including without FX (ready=%s)',ready=>{
 const f=fixture();try{const fx=f.weapons.fx!;Object.defineProperty(fx,'ready',{value:ready});f.crowd.people=[];
  f.weapons.onObjectShot=(...args)=>{f.order.push('object');expect(args[5]).toBe(false);f.sim.world.removeRigidBody(f.body);};
  const finish=f.weapons.prepareNpcBulletImpact(f.hit(),f.point,22,f.direction);expect(f.body.isValid()).toBe(true);expect(f.collider.parent()!.handle).toBe(f.body.handle);f.order.push('route');finish?.(false);
  expect(f.body.isValid()).toBe(false);expect(f.order).toEqual(ready?['audio','surface','route','object']:['audio','route','object']);expect(f.blood).not.toHaveBeenCalled();
 }finally{f.dispose();}
});

test('damage queries include non-lockable peds and exclude hidden or disabled bodies',()=>{
 const f=fixture();try{
  f.ped.neverTargeted=true;
  expect(f.crowd.targets()).toHaveLength(0);
  expect(f.crowd.targets(true)).toHaveLength(1);
  f.ped.outsideArea=true;
  expect(f.crowd.targets(true)).toHaveLength(0);
  f.ped.outsideArea=false;f.body.setEnabled(false);
  expect(f.crowd.targets(true)).toHaveLength(0);
 }finally{f.dispose();}
});
test('tear gas chokes active NPCs without blast reactions and respects fireproofing',()=>{
 const f=fixture();try{
  const gas=()=>(f.weapons as any).setPedsChoking(f.point,false);
  f.ped.neverTargeted=true;
  f.ped.proofs={fire:true};gas();expect(f.ped.health).toBe(100);
  f.ped.proofs={explosion:true};f.ped.stagger=0;f.ped.armour=0;
  f.ped.view.hasReaction=()=>true;f.ped.view.playReaction=vi.fn();
  gas();
  expect(f.ped.lastWeaponDamage).toBe(17);
  expect(f.ped.view.playReaction).toHaveBeenCalledWith('gas_cwr',Infinity,false,0,true,expect.any(Number));
  expect(f.ped.health).toBe(99);
 }finally{f.dispose();}
});
test('mission peds remain ordinary weapon targets but tear gas passes them over',()=>{
 const f=chokingFixture();try{
  f.ped.mission=true;
  expect(f.crowd.targets(true)).toHaveLength(1);
  const gas=()=>(f.weapons as any).setPedsChoking(f.point,false);
  gas();
  expect(f.ped.health).toBe(100);
  expect(f.ped.choking).toBeUndefined();
  f.ped.mission=false;
  gas();
  expect(f.ped.health).toBe(99);
 }finally{f.dispose();}
});
test.each([.9,.3])('tear gas measures the ped origin independently of the collider centre at %f',height=>{
 const f=chokingFixture();try{
  f.body.setTranslation({x:0,y:height,z:-5},true);
  const gas=(y:number)=>(f.weapons as any).setPedsChoking({...f.point,y},false);
  // At y=-4 the cloud’s upper face meets the ped origin at y=1. The collider centre is inside.
  gas(-4);
  expect(f.ped.health).toBe(100);
  gas(5.95);
  expect(f.ped.health).toBe(99);
  expect(f.ped.actor.player.position.y).toBe(0);
 }finally{f.dispose();}
});
test.each([41,42])('an NPC spray hit with weapon %i respects player-only protection',weapon=>{
 const f=fixture();try{
  f.ped.onlyDamagedByPlayer=true;
  expect(f.crowd.damageCollider(f.collider.handle,1,f.direction,'spray',{weapon,byPlayer:false})).toBe(false);
  expect(f.ped.health).toBe(100);
 }finally{f.dispose();}
});
function chokingFixture(weapon=17){
 const f=fixture(),{ped,crowd}=f;
 const reactions=new Map(['gas_cwr','idle_tired','hit_front'].map(name=>[name,{duration:.5,restore:vi.fn()}]));
 const view=ped.view=Object.assign(Object.create(NativeCharacter.prototype),{reactions});
 ped.armour=ped.down=ped.stagger=0;
 crowd.onPain=vi.fn();crowd.clock=0;crowd.frameDue=true;
 const hit=()=>crowd.damageCollider(f.collider.handle,1,f.direction,'spray',{weapon,byPlayer:false});
 const tick=(frames=1)=>{
  for(let i=0;i<frames;i++){
   crowd.clock+=1/30;crowd.stepStagger(ped,1/30);view.stepReaction(1/30);
  }
 };
 return {...f,view,hit,tick};
}
test.each([17,41,42])('choking from weapon %i requests a cough on active game frames between hits',weapon=>{
 const {ped,crowd,hit,view,dispose}=chokingFixture(weapon);try{
  hit();hit();
  expect(view.reactionName).toBe('gas_cwr');
  expect(crowd.onPain).not.toHaveBeenCalled();
  crowd.frameDue=false;crowd.stepStagger(ped,1/60);
  expect(crowd.onPain).not.toHaveBeenCalled();
  crowd.frameDue=true;crowd.stepStagger(ped,1/60);
  expect(crowd.onPain).toHaveBeenCalledWith(ped,ped.actor.player.position,'cough');
  crowd.stepStagger(ped,1/30);
  expect(crowd.onPain).toHaveBeenCalledTimes(2);
  view.playReaction('hit_front');ped.stagger=.5;crowd.stepStagger(ped,1/30);
  expect(view.reactionName).toBe('hit_front');
  expect(ped.stagger).toBeCloseTo(.5-1/30);
  hit();ped.health=0;crowd.stepStagger(ped,1/30);
  expect(view.reactionName).toBeUndefined();
  expect(crowd.onPain).toHaveBeenCalledTimes(2);
 }finally{dispose();}
});
test('choking loops through the timed tired recovery, then frees the ped after fading',()=>{
 const {ped,crowd,hit,tick,view,dispose}=chokingFixture();
 const random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  hit();
  expect(view.reaction.speed).toBe(.75);
  tick(30);
  expect(view.reactionName).toBe('gas_cwr');
  expect(ped.choking.remainingMs).toBe(10);
  tick();
  expect(view.reactionName).toBe('idle_tired');
  expect(ped.choking.remainingMs).toBe(1033);
  tick(31);
  expect(view.reactionName).toBe('idle_tired');
  expect(crowd.onPain).toHaveBeenCalledTimes(62);
  tick();
  expect(view.reaction.finishBlend).toBeCloseTo(1-4/30);
  expect(ped.stagger).toBeGreaterThan(0);
  tick(8);
  expect(view.reactionName).toBeUndefined();
  expect(ped.stagger).toBe(0);
  expect(ped.choking).toBeUndefined();
 }finally{random.mockRestore();dispose();}
});
test('repeated exposure refreshes the cower, and recovery carries over if interrupted',()=>{
 const {ped,hit,tick,view,dispose}=chokingFixture();
 const random=vi.spyOn(Math,'random').mockReturnValue(.5);
 try{
  hit();tick(30);
  const cower=view.reaction;
  hit();
  expect(view.reaction).toBe(cower);
  expect(ped.choking.remainingMs).toBe(1500);
  tick(46);
  expect(ped.choking.remainingMs).toBe(2533);
  tick(20);hit();
  expect(view.reactionName).toBe('gas_cwr');
  expect(view.reaction.speed).toBeCloseTo(.95);
  tick(46);
  expect(view.reactionName).toBe('idle_tired');
  expect(ped.choking.remainingMs).toBe(2533-20*33+1533);
 }finally{random.mockRestore();dispose();}
});
test('prolonged exposure caps recovery with a separate random draw',()=>{
 const {ped,hit,tick,dispose}=chokingFixture();
 const random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  for(let i=0;i<9;i++){hit();tick(30);}
  random.mockReturnValueOnce(0).mockReturnValueOnce(.25);
  tick();
  expect(ped.choking).toMatchObject({phase:'idle_tired',remainingMs:9000});
 }finally{random.mockRestore();dispose();}
});

test.each([17,16,39])('a delayed NPC projectile (%i) credits the thrower on CJ and a previously player-hit bystander',weapon=>{
 const f=chokingFixture(),random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  const {crowd,sim,ped,weapons,point}=f;
  ped.health=1000;ped.lastDamagedBy={player:true};
  crowd.hit=vi.fn();crowd.frighten=vi.fn();
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,-50));
  const source={id:10,body,health:0};
  crowd.people.push(source);
  sim.player.position={x:0,y:0,z:-2};sim.playerBody.setTranslation({x:0,y:1,z:-2},true);
  weapons.projectiles.push({id:1,weapon,position:{...point},velocity:{x:0,y:0,z:0},fuse:weapon===17?15:0,stuck:true,byPlayer:false,owner:body.handle});
  if(weapon===39)weapons.useDetonator();
  else weapons.tick(1/30);
  expect(sim.lastWeaponDamage).toBe(weapon===17?17:51);
  expect(sim.lastDamageSource?.ped).toBe(source);
  expect(ped.lastDamagedBy.ped).toBe(source);
  expect(ped.lastDamagedBy.player).toBeUndefined();
  expect(f.crime).not.toHaveBeenCalled();
 }finally{random.mockRestore();f.dispose();}
});

test('a Molotov fire carries the thrower to CJ and a bystander until the source is removed',()=>{
 const f=chokingFixture(),random=vi.spyOn(Math,'random').mockReturnValue(.5);
 try{
  const {crowd,sim,ped,point}=f,w=f.weapons as any;
  crowd.frighten=vi.fn();
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,-50));
  const collider=sim.world.createCollider(RAPIER.ColliderDesc.ball(.4),body);
  const source={id:10,body,collider,health:0};
  crowd.people.push(source);
  sim.player.grounded=true;sim.player.position={x:0,y:0,z:-1};
  w.explode(point,1,undefined,source);
  w.tick(1/30);
  expect(w.fires.fireOn('player')).toBeDefined();
  expect(w.fires.fireOn(f.collider.handle)).toBeDefined();
  expect(ped.highestEvent?.type).toBe(58);
  expect(crowd.isRespondingToEvent(ped,58)).toBe(true);
  expect(sim.lastWeaponDamage).toBe(37);
  expect(ped.lastWeaponDamage).toBe(37);
  expect(sim.lastDamageSource?.ped).toBe(source);
  expect(ped.lastDamagedBy?.ped).toBe(source);
  crowd.people.pop();sim.world.removeRigidBody(body);
  const other=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const replacement=sim.world.createCollider(RAPIER.ColliderDesc.ball(.4),other);
  crowd.people.push({id:11,body:other,collider:replacement,health:0});
  sim.lastDamageSource=undefined;ped.lastDamagedBy=undefined;
  const before=sim.player.health;
  w.tick(1/30);
  expect(sim.player.health).toBeLessThan(before);
  expect(sim.lastDamageSource).toBeUndefined();
  expect(ped.lastDamagedBy).toBeUndefined();
  expect(f.crime).not.toHaveBeenCalled();
 }finally{random.mockRestore();f.dispose();}
});

test('gas from a removed thrower preserves the previous attacker without crediting CJ or the replacement body',()=>{
 const f=chokingFixture(),random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  const {crowd,sim,ped,weapons,point}=f;
  const prior={player:true};
  ped.lastDamagedBy=prior;
  const old=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),owner=old.handle;
  sim.world.removeRigidBody(old);
  const replacement=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  crowd.people.push({id:11,body:replacement,health:0});
  weapons.projectiles.push({id:1,weapon:17,position:{...point},velocity:{x:0,y:0,z:0},fuse:15,stuck:true,byPlayer:false,owner});
  weapons.tick(1/30);
  expect(ped.lastWeaponDamage).toBe(17);
  expect(ped.lastDamagedBy).toBe(prior);
  expect(f.crime).not.toHaveBeenCalled();
 }finally{random.mockRestore();f.dispose();}
});

test('accepted zero-damage rounds leave both records alone while armour-only hits update both',()=>{
 const f=fixture();try{
  const {crowd,ped,collider,direction,point}=f;
  const prior={ped:{}},source={},shooter={pedType:'COP',damageSource:source};
  Object.assign(ped,{lastDamagedBy:prior,lastWeaponDamage:33,armour:20});
  crowd.noteEvent=vi.fn();crowd.damageResponse=vi.fn(()=>true);
  expect(crowd.damageCollider(collider.handle,0,direction,'bullet',{weapon:22,piece:3})).toBeTruthy();
  expect(ped.lastDamagedBy).toBe(prior);expect(ped.lastWeaponDamage).toBe(33);
  expect(crowd.noteEvent).toHaveBeenCalledOnce();
  const mountedHit=(damage:number)=>crowd.npcBulletHit(collider.handle,damage,28,direction,point,3,shooter);
  expect(mountedHit(0)).toBe(true);
  expect(ped.lastDamagedBy).toBe(prior);expect(ped.lastWeaponDamage).toBe(33);
  expect(crowd.applyReaction).toHaveBeenCalledTimes(2);
  expect(mountedHit(5)).toBe(true);
  expect(ped.health).toBe(100);expect(ped.armour).toBe(15);
  expect(ped.lastDamagedBy.ped).toBe(source);expect(ped.lastWeaponDamage).toBe(28);
  crowd.damageCollider(collider.handle,1,direction,'bullet',{weapon:22,piece:3});
  expect(ped.health).toBe(100);expect(ped.armour).toBe(14);
  expect(ped.lastDamagedBy).toEqual({player:true});expect(ped.lastWeaponDamage).toBe(22);
 }finally{f.dispose();}
});

test('fire records its starter only on positive damage and an anonymous fatal burn gives no player credit',()=>{
 const f=fixture();try{
  const {crowd,ped,collider,direction}=f,starter={};
  ped.lastDamagedBy={ped:starter};ped.lastWeaponDamage=24;ped.view.playReaction=vi.fn();
  const burn=(damage:number,byPlayer:boolean,sourcePed?:object)=>crowd.damageCollider(collider.handle,damage,direction,'fire',{weapon:37,byPlayer,sourcePed});
  burn(0,true);expect(ped.lastDamagedBy.ped).toBe(starter);expect(ped.lastWeaponDamage).toBe(24);
  burn(1,true);expect(ped.lastDamagedBy).toEqual({player:true});expect(ped.lastWeaponDamage).toBe(37);
  burn(1,false,starter);expect(ped.lastDamagedBy.ped).toBe(starter);
  burn(1,true);burn(100,false);
  expect(ped.lastDamagedBy).toEqual({player:true});expect(ped.health).toBe(0);
  expect(crowd.onKill).toHaveBeenCalledOnce();expect(crowd.onKill.mock.calls[0][0].byPlayer).toBe(false);
 }finally{f.dispose();}
});

test.each(['drive-by','anonymous'] as const)('an accepted %s round outranks a heard shot without inventing a foot attacker',mode=>{
 const f=fixture();
 try{
  const {crowd,ped,collider,direction,point}=f;
  const rider={pedType:'COP',damageSource:{}};
  const fire=()=>mode==='drive-by'
   ?crowd.npcBulletHit(collider.handle,5,28,direction,point,3,rider)
   :crowd.instantHitRound(collider.handle,5,direction,point,3);
  Object.assign(ped,{mission:true,armour:20,proofs:{bullet:true}});
  crowd.noteEvent(ped,15);
  fire();
  expect(ped.highestEvent.type).toBe(15);
  expect(ped.armour).toBe(20);
  ped.proofs.bullet=false;
  fire();
  expect(ped.highestEvent).toMatchObject({type:9,priority:65});
  expect(ped.health).toBe(100);
  expect(ped.armour).toBe(15);
  expect(ped.event).toBeUndefined();
  expect(ped.lastDamagedBy?.ped).toBe(mode==='drive-by'?rider.damageSource:undefined);
  crowd.clearMissionEvents();
  expect(ped.highestEvent).toBeUndefined();
  ped.health=0;
  fire();
  expect(ped.highestEvent).toBeUndefined();
 }finally{f.dispose();}
});

test('a pedestrian reports ignition once and responds until the fire task ends',()=>{
 const f=fixture();try{
  const {crowd,ped,collider,direction}=f;
  Object.assign(ped,{mission:true,proofs:{fire:true}});
  const burn=()=>crowd.damageCollider(collider.handle,2,direction,'fire',{weapon:37,byPlayer:true});
  expect(burn()).toBe(false);
  expect(ped.highestEvent).toBeUndefined();
  ped.proofs.fire=false;
  crowd.noteEvent(ped,9);
  burn();
  expect(ped.highestEvent).toEqual({type:58,priority:66});
  expect(crowd.isRespondingToEvent(ped,58)).toBe(true);
  expect(crowd.isRespondingToEvent(ped,9)).toBe(false);
  crowd.clearMissionEvents();
  burn();
  expect(ped.health).toBe(96);
  expect(ped.lastWeaponDamage).toBe(37);
  expect(ped.highestEvent).toBeUndefined();
  expect(crowd.isRespondingToEvent(ped,58)).toBe(true);
  ped.onFire=0;ped.flee=.5;
  expect(crowd.isRespondingToEvent(ped,58)).toBe(false);
  burn();
  expect(ped.highestEvent?.type).toBe(58);
 }finally{f.dispose();}
});
