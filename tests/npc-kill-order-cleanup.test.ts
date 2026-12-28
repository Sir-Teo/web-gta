import {expect,test,vi} from 'vitest';
import {NativeCharacter} from '../src/render/NativeCharacter';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

function guard(){
 const target={health:100};
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  resolveScriptPed:()=>target,rejoinWander:vi.fn(),chooseTarget:vi.fn(),
 });
 const rootMotion={delta:(from:number,to:number)=>({x:0,y:to-from,z:0})};
 const reactions=new Map(['gun_butt','gun_butt_crouch','fighta_1','police_fire'].map(name=>[name,{duration:.6,rootMotion,restore:vi.fn()}]));
 const view=Object.assign(Object.create(NativeCharacter.prototype),{reactions}) as NativeCharacter;
 const gunState={rounds:13,active:false,time:0,reload:0,burstLeft:0};
 const p={mission:true,health:100,retaliate:0,view,gunState,order:undefined,foe:undefined};
 world.giveSequence(p,[{kind:'killPed',target:2,seconds:1},{kind:'standStill',seconds:5}],false);
 expect(p.foe).toBe(target);
 return {world,p,view,target,gunState};
}

// FlushImmediately aborts the gun or fight association at priority 2
// (0x614ab4, 0x610a3c). Its forward movement must end with the attack.
test.each(['gun_butt','gun_butt_crouch','fighta_1'])('an immediate clear stops the root motion of %s',clip=>{
 const {world,p,view,target}=guard();
 if(clip==='fighta_1')Object.assign(p,{fight:{clip}});
 else Object.assign(p,{pistolWhip:{time:0,struck:false,duration:.6,crouched:clip==='gun_butt_crouch',target}});
 view.playMeleeReaction(clip);
 expect(view.meleeForwardStep(1/30)?.forward).toBeGreaterThan(0);
 world.clearTasks(p,'immediate');
 expect(view.meleeForwardStep(1/30)).toBeUndefined();
 expect(view.reactionName).toBeUndefined();
 expect(p.retaliate).toBe(0);
});

test.each(['sequence','ordinary','release'])('%s ends a guard attack without carrying gunfire over to the next task',mode=>{
 const {world,p,view,gunState}=guard();
 const gunFight={shooting:true,lastAttack:2.25};
 const guardWithHistory=Object.assign(p,{gunFight});
 Object.assign(gunState,{active:true,time:.08,burstLeft:2});
 view.playReaction('police_fire');
 if(mode==='sequence')world.startNextOrder(p);
 else if(mode==='ordinary')world.clearTasks(p,'ordinary');
 else world.releaseScripted(p,false);
 expect(p.retaliate).toBe(0);
 expect(p.foe).toBeUndefined();
 expect(guardWithHistory.gunFight).toEqual({shooting:false,lastAttack:2.25});
 expect(gunState).toMatchObject({rounds:13,active:false,burstLeft:0});
 expect(view.reactionName).toBeUndefined();
});

test('SET_CHAR_KEEP_TASK preserves the active guard attack on release',()=>{
 const {world,p,target}=guard();
 world.releaseScripted(p,true);
 expect(p.order).toMatchObject({kind:'killPed'});
 expect(p.foe).toBe(target);
 expect(p.retaliate).toBe(1);
});
