import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

const info=nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),31,1)!;
const position={x:0,y:0,z:0};
const guardOrder={kind:'killPed',target:1,seconds:Infinity,armedAction:{flags:4,actionDelay:3000,actionChance:100}};

function setup(){
 const player={position:{...position,z:5},health:100};
 const target={actor:{player:{position:{...position,z:24}}},health:100};
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  resolveScriptPed:(id:number)=>id===1?'player':target,sim:{player},people:[target],frameDue:true,
 });
 const state={position,crouched:false};
 const gun={rounds:28,active:true,time:.13,reload:0,burstLeft:3,pause:0};
 const view={reactionName:'police_fire',hasReaction:()=>true,clearReaction(){this.reactionName='';},
  playReaction:vi.fn(),setWeaponAim:vi.fn()};
 const p={actor:{player:state},view,mission:true,health:100,down:0,retaliate:0,weapon:{info,reloadSeconds:2},gunState:gun};
 const step=(ms:number)=>{world.clock=ms/1000;world.stepArmedDuck(p);return state.crouched;};
 const shoot=()=>world.stepPedGun(p,p.weapon,position,player.position,[],1/60,true);
 return {world,p,state,gun,player,target,step,shoot};
}

test('a timed duck changes firing loops only after each blend, without refilling or discarding the burst',()=>{
 const {world,p,gun,step,shoot}=setup();
 world.giveOrder(p,guardOrder);
 expect(step(5000)).toBe(false);
 expect(step(5001)).toBe(true);
 expect(gun).toMatchObject({rounds:28,active:false,time:0,burstLeft:3});
 expect(p.view.reactionName).toBe('');
 step(5250);shoot();
 expect(gun.active).toBe(false);
 step(5251);shoot();
 expect(gun.active).toBe(true);
 expect(p.view.playReaction).toHaveBeenCalledWith('police_crouch_fire',info.loop2.end,false,0);
 expect(step(8001)).toBe(true);
 expect(gun.active).toBe(true);
 expect(step(8002)).toBe(true);
 expect(step(8251)).toBe(true);shoot();
 expect(gun.active).toBe(false);
 expect(step(8252)).toBe(false);shoot();
 expect(p.view.playReaction).toHaveBeenLastCalledWith('police_fire',info.loop.end,false,0);
 expect(step(10001)).toBe(false);
 expect(step(10002)).toBe(true);
});

test('a distant NPC consumes the interval and a repeated sequence gets a fresh armed task',()=>{
 const {world,p,target,step}=setup();
 const order={...guardOrder,target:2};
 world.giveSequence(p,[order],true);
 expect(step(6000)).toBe(false);
 target.actor.player.position.z=4;
 expect(step(11000)).toBe(false);
 world.startNextOrder(p);
 expect(step(11000)).toBe(true);
 expect(order.armedAction).toEqual({flags:4,actionDelay:3000,actionChance:100});
});

test('a secondary duck loses control on the fifth missed game frame, even with an unlimited timer',()=>{
 const {world,p,step}=setup();
 world.giveOrder(p,{...guardOrder,armedAction:{...guardOrder.armedAction,actionDelay:0}});
 expect(step(4000)).toBe(true);
 expect(step(9000)).toBe(true);
 world.giveOrder(p,{kind:'standStill',seconds:1});
 for(let i=0;i<9;i++){
  world.frameDue=i%2===1;
  expect(step(9000+i*1000/60)).toBe(true);
 }
 world.frameDue=true;
 expect(step(9150)).toBe(false);
});

test('task cleanup, knockdown and losing the gun release only the secondary crouch',()=>{
 const {world,p,state,step}=setup();
 for(const mode of ['ordinary','immediate']){
  world.giveOrder(p,guardOrder);
  expect(step(6000)).toBe(true);
  world.clearTasks(p,mode);
  expect(state.crouched).toBe(false);
 }
 world.giveOrder(p,guardOrder);
 expect(step(7000)).toBe(true);
 p.down=1;expect(step(7017)).toBe(false);
 p.down=0;
 world.giveOrder(p,guardOrder);
 expect(step(7100)).toBe(true);
 world.giveOrder(p,{kind:'duck',crouch:true});
 world.giveOrder(p,guardOrder);
 expect(step(18000)).toBe(true);
 world.clearTasks(p);
 expect(state.crouched).toBe(true);
 world.giveOrder(p,{kind:'duck',crouch:false});
 world.giveOrder(p,guardOrder);
 expect(step(20000)).toBe(true);
 world.clearWeapon(p,31);
 expect(state.crouched).toBe(false);
 expect(step(30000)).toBe(false);
});

test('a nearly finished reload waits for the crouched animation and keeps the remaining ammo cap',()=>{
 const {world,p,gun,step,shoot}=setup();
 Object.assign(gun,{rounds:0,reload:.05,active:false});
 Object.assign(p,{totalAmmo:8});
 p.view.reactionName='police_reload';
 world.giveOrder(p,guardOrder);
 for(let frame=0;frame<15;frame++){
  step(6000+frame*1000/60);shoot();
 }
 expect(p.view.reactionName).toBe('');
 expect(p.view.playReaction).not.toHaveBeenCalled();
 expect(gun.rounds).toBe(0);
 step(6250);shoot();
 expect(p.view.playReaction).toHaveBeenCalledWith('police_crouch_reload',2,true);
 for(let frame=1;frame<107;frame++){step(6250+frame*1000/60);shoot();}
 expect(gun.rounds).toBe(0);
 for(let frame=107;frame<=108;frame++){step(6250+frame*1000/60);shoot();}
 expect(gun.rounds).toBe(8);
 expect(gun.reload).toBe(0);
 expect(p.view.playReaction).toHaveBeenCalledTimes(1);
});
