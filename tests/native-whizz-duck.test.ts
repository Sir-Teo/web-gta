import {expect,test} from 'vitest';
import {EVENT,TASK,takesPriorityOverCurrentEvent} from '../src/ped/nativeDecisionMaker';
import {whizzDuckResponse,stepWhizzCounter} from '../src/simulation/nativeWhizzDuck';

test('a fresh whizz duck takes 3000–4999 ms with a 1000 ms whizz counter',()=>{
 expect(TASK.duckWhileShotsWhizzing).toBe(311);
 expect(whizzDuckResponse(undefined,undefined,()=>0)).toEqual({slot:'primary',durationMs:3000,whizzMs:1000});
 const ordinary={durationMs:2000,whizzMs:-1};
 expect(whizzDuckResponse(ordinary,ordinary,()=>0x1ffff)).toEqual({slot:'primary',durationMs:4999,whizzMs:1000});
});

test('restart prefers the simplest active duck before an eligible secondary and retains duration',()=>{
 const active={durationMs:3431,whizzMs:0},secondary={durationMs:4123,whizzMs:1000};
 expect(whizzDuckResponse(active,secondary,()=>65535)).toEqual({slot:'primary',durationMs:3431,whizzMs:2499});
 expect(whizzDuckResponse({...active,whizzMs:-1},secondary,()=>32768)).toEqual({slot:'secondary',durationMs:4123,whizzMs:1750});
});

test('ProcessPed writes duration minus the current frame into the signed counter, only while positive',()=>{
 const duck={durationMs:3431,whizzMs:1000};
 expect(stepWhizzCounter(duck,1/30)).toBe(3398);
 expect(stepWhizzCounter({...duck,whizzMs:3398},1/60)).toBe(3415);
 expect(stepWhizzCounter({...duck,whizzMs:0},1/60)).toBe(0);
 expect(stepWhizzCounter({...duck,whizzMs:-1},1/60)).toBe(-1);
 expect(stepWhizzCounter({...duck,durationMs:65535},1/60)).toBe(-17);
});

test('a whizz outranks an audible shot, and only a player can interrupt an NPC whizz with another',()=>{
 const whizz=EVENT.shotFiredWhizzedBy,npc={type:whizz,source:{}};
 expect(takesPriorityOverCurrentEvent({type:EVENT.shotFired},whizz)).toBe(true);
 expect(takesPriorityOverCurrentEvent({type:EVENT.damage},whizz)).toBe(false);
 expect(takesPriorityOverCurrentEvent(npc,EVENT.shotFired)).toBe(false);
 expect(takesPriorityOverCurrentEvent(npc,whizz)).toBe(true);
 expect(takesPriorityOverCurrentEvent(npc,whizz,{})).toBe(false);
 expect(takesPriorityOverCurrentEvent({type:whizz},whizz)).toBe(false);
});
