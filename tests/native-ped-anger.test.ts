import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {incrementPedAnger,scanPedAnger,type PedAnger} from '../src/ped/nativePedAnger';
import {EVENT,EVENT_PRIORITY,readDecisionMaker} from '../src/ped/nativeDecisionMaker';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

test('bumps and near misses share a 3000 ms timer and raise each event only once',()=>{
 const ped:{anger?:PedAnger}={};
 const hit=(ms:number,amount:1|2)=>{
  incrementPedAnger(ped,ms,amount);
  return [ped.anger!.level,scanPedAnger(ped.anger!)];
 };
 expect(hit(1000,1)).toEqual([1,undefined]);
 expect(hit(3999,2)).toEqual([1,undefined]);
 expect(hit(4000,2)).toEqual([3,undefined]);
 expect(hit(7000,1)).toEqual([4,EVENT.lowAngerAtPlayer]);
 expect(hit(10000,2)).toEqual([6,undefined]);
 expect(hit(13000,2)).toEqual([8,EVENT.highAngerAtPlayer]);
 expect(hit(14000,1)).toEqual([8,undefined]);
 expect(hit(60000,1)).toEqual([9,undefined]);
 expect([EVENT_PRIORITY[50],EVENT_PRIORITY[51]]).toEqual([33,34]);
});

test('the anger byte wraps and a single scan emits only the highest threshold crossed',()=>{
 const ped={anger:{level:255,previous:255,nextMs:0}};
 incrementPedAnger(ped,0,2);
 expect(ped.anger.level).toBe(1);
 expect(scanPedAnger(ped.anger)).toBeUndefined();
 for(let t=3000;t<=9000;t+=3000)incrementPedAnger(ped,t,2);
 expect(scanPedAnger(ped.anger)).toBe(51);
 expect(scanPedAnger(ped.anger)).toBeUndefined();
});

const normal=readDecisionMaker(readFileSync('public/play/world/files/data/decision/allowed/R_Norm.ped','utf8'));
test.each([[0,'flee'],[.3,'fight'],[.95,'none']] as const)('neutral high anger uses R_Norm at %s', (roll,expected)=>{
 const p={health:100,decisionMaker:2,anger:{level:7,previous:6,nextMs:9000},highestEvent:undefined};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  catalog:{decisionMakers:{2:normal}},damageRandom:{next:()=>Math.floor(roll*32768)},
  startTrackedPlayerFlee:vi.fn(),killPedOnFoot:vi.fn(),
 });
 crowd.processPedAnger(p);crowd.processPedAnger(p);
 expect(p.highestEvent).toEqual({type:51,priority:34});
 expect(crowd.startTrackedPlayerFlee).toHaveBeenCalledTimes(expected==='flee'?1:0);
 expect(crowd.killPedOnFoot).toHaveBeenCalledTimes(expected==='fight'?1:0);
 if(expected==='flee')expect(crowd.startTrackedPlayerFlee).toHaveBeenCalledWith(p,60);
 if(expected==='fight')expect(crowd.killPedOnFoot).toHaveBeenCalledWith(p,undefined,51);
});

test('a higher priority damage response keeps control but consumes the threshold',()=>{
 const p={health:100,retaliate:1,event:{type:EVENT.damage},anger:{level:4,previous:2,nextMs:3000},highestEvent:undefined};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{decide:vi.fn()});
 crowd.processPedAnger(p);
 expect(p.highestEvent).toEqual({type:50,priority:33});
 p.retaliate=0;crowd.processPedAnger(p);
 expect(crowd.decide).not.toHaveBeenCalled();
});
