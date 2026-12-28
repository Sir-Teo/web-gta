import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

function setup(type=7){
 const player={position:{x:0,y:0,z:4},health:100};
 const actor={player:{heading:0,position:{x:0,y:0,z:0}}};
 const view={reactionName:'',hasReaction:()=>true,playReaction:(clip:string)=>{view.reactionName=clip;},clearReaction:()=>{view.reactionName='';}};
 const p={actor,view,scriptPedType:type,mission:true,headingChange:8,health:100,down:0,flee:0,retaliate:0};
 const foe={actor:{player:{position:{x:0,y:0,z:3}}},view:{headPosition:()=>({x:0,y:.2,z:3})},health:100,follow:false};
 const say=vi.fn(),random=vi.fn(()=>.5);
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  clock:3,sim:{player},playerView:()=>undefined,people:[p,foe],deadPedRandom:random,onAfterKillSpeech:say,
  onScreen:()=>true,populationStreamingBusy:()=>false,
 });
 const step=()=>crowd.stepKillResponse(p,1/60);
 const tick=()=>crowd.stepAfterKill(p,crowd.people[0].order,1/60);
 return {crowd,p:crowd.people[0],foe,player,say,random,step,tick};
}

test('a timed sequence starts its clock on activation and keeps it through the after-kill signal',()=>{
 const {crowd,p,foe,tick}=setup();
 let now=3000;
 crowd.gameTimeMs=()=>now;
 crowd.resolveScriptPed=()=>foe;
 crowd.giveSequence(p,[{kind:'standStill',seconds:2},{kind:'killPed',target:2,seconds:1},{kind:'standStill',seconds:5}],false);
 now=5000;
 crowd.startNextOrder(p);
 expect(p.order.kind).toBe('killPed');
 foe.health=0;
 expect(crowd.beginAfterKill(p,foe)).toBe(true);
 now=6000;tick();expect(p.order.kind).toBe('afterKill');
 now++;tick();expect(p.order).toMatchObject({kind:'standStill',remaining:5});
});

test('a decision response follows only its own target, consuming the first delay draw without waiting for it',()=>{
 const {crowd,p,foe,say,random,step,tick}=setup();
 crowd.setFlag(p,'signalAfterKill',false);
 crowd.killPedOnFoot(p,foe);
 crowd.setFlag(p,'signalAfterKill',true);
 step();expect(say).not.toHaveBeenCalled();
 p.weapon={info:{type:22}};
 foe.health=0;step();step();
 expect(say.mock.calls).toEqual([[p,258]]);
 expect(p.retaliate).toBe(0);
 expect(p.look.endTime).toBe(8000);expect(p.trackedLook.position()).toEqual({x:0,y:.2,z:3});
 expect(random).toHaveBeenCalledTimes(1);
 tick();tick();expect(p.order).toMatchObject({phase:'delay',until:3.75});
 crowd.clock=3.749;tick();expect(p.view.reactionName).toBe('');
 crowd.clock=3.75;tick();expect(p.view.reactionName).toBe('gsign3lh');
 p.view.clearReaction();tick();expect(p.view.reactionName).toBe('prtial_gngtlke');
 crowd.clearTasks(p);expect(p.view.reactionName).toBe('');expect(crowd.hasScriptTask(p)).toBe(false);
});

test.each(['target','event','deleted','interrupted','expired','newOrder','cleared'] as const)('a cancelled %s response cannot signal after the old target dies',reason=>{
 const {crowd,p,foe,say,step}=setup();
 crowd.killPedOnFoot(p,foe);
 if(reason==='target')p.foe=undefined;
 if(reason==='event')p.event={...p.event};
 if(reason==='deleted')crowd.people.pop();
 if(reason==='interrupted')p.flee=2;
 if(reason==='expired')p.retaliate=1/60;
 if(reason==='newOrder')crowd.giveOrder(p,{kind:'standStill',seconds:2});
 if(reason==='cleared')crowd.clearTasks(p);
 step();expect(p.killResponse).toBeUndefined();
 foe.health=0;p.foe=foe;p.retaliate=2;p.flee=0;step();
 expect(say).not.toHaveBeenCalled();expect(p.order?.kind).not.toBe('afterKill');
});

test('cop context 14 precedes the flag check, while a player victim gets only 259',()=>{
 const {crowd,p,foe,say,player,step}=setup(6);
 crowd.setFlag(p,'signalAfterKill',false);crowd.killPedOnFoot(p,foe);
 foe.health=0;step();expect(say.mock.calls).toEqual([[p,14]]);expect(p.order).toBeUndefined();
 crowd.setFlag(p,'signalAfterKill',true);crowd.killPedOnFoot(p);
 player.health=0;step();expect(say.mock.calls).toEqual([[p,14],[p,259]]);
});

test('a CJ recruit suppresses 258, and a civilian attacker skips GHANDS but can finish with GANGS',()=>{
 const {crowd,p,foe,say,step,tick}=setup(4);
 foe.follow=true;crowd.killPedOnFoot(p,foe);foe.health=0;step();tick();tick();
 expect(say).not.toHaveBeenCalled();expect(p.view.reactionName).toBe('prtial_gngtlke');
 p.view.clearReaction();tick();expect(crowd.hasScriptTask(p)).toBe(false);
});

test.each(['busy','fast'] as const)('speech is requested before SignalAtPed rejects a %s scene',reason=>{
 const {crowd,p,foe,say,step}=setup();
 crowd.populationStreamingBusy=()=>reason==='busy';crowd.playerVehicleSpeed=()=>reason==='fast'?.201:0;
 crowd.killPedOnFoot(p,foe);foe.health=0;step();
 expect(say.mock.calls).toEqual([[p,258]]);expect(p.order).toBeUndefined();expect(p.look).toBeUndefined();
});
