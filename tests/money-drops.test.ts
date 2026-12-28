import {expect,test} from 'vitest';
import {MoneyDrops,deadPedMoney,moneyWads,pedMoneyCount} from '../src/simulation/MoneyDrops';
import {readPedGroups} from '../src/assets/pedGroups';
import {readFileSync} from 'node:fs';

const sequence=(...values:number[])=>{let i=0;return ()=>values[i++%values.length];};
const randSequence=(...draws:number[])=>sequence(...draws.map(draw=>draw/0x10000));
test('m_nMoneyCount: 3% carry 400, business and rich peds 20–69, others 0–24',()=>{
 expect(pedMoneyCount(sequence(.01),false)).toBe(400);
 expect(pedMoneyCount(sequence(.5,0),true)).toBe(20);expect(pedMoneyCount(sequence(.5,.99999),true)).toBe(0xffff%50+20);
 expect(pedMoneyCount(sequence(.5,.99999),false)).toBe(0xffff%25);
});
test('CreateDeadPedMoney skips cops, medics, firemen and small change',()=>{
 expect(deadPedMoney({money:40,pedType:'CIVMALE'})).toBe(40);
 expect(deadPedMoney({money:9,pedType:'CIVMALE'})).toBe(0);
 expect(deadPedMoney({money:10,pedType:'CIVMALE'})).toBe(10);
 // A script's ped drops only money SET_CHAR_MONEY gave it (bMoneyHasBeenGivenByScript).
 expect(deadPedMoney({money:40,pedType:'CIVMALE',mission:true})).toBe(0);
 expect(deadPedMoney({money:500,pedType:'CIVMALE',mission:true,moneyByScript:true})).toBe(500);
 expect(deadPedMoney({money:400,officer:true})).toBe(0);
 expect(deadPedMoney({money:400,pedType:'MEDIC'})).toBe(0);expect(deadPedMoney({money:400,pedType:'FIREMAN'})).toBe(0);
});
test.each([[-32768,32768],[-1,65535],[65545,0],[65546,10]])(
 'CreateDeadPedMoney reads the low 16 bits of a scripted amount %i as unsigned before applying the minimum',(money,amount)=>{
  expect(deadPedMoney({money,mission:true,moneyByScript:true})).toBe(amount);
 });
test('CreateSomeMoney splits into at most seven wads with independent 1.5-unit axis steps',()=>{
 const wads=moneyWads({x:0,y:0,z:0},400,randSequence(64,0,0));
 expect(wads).toHaveLength(7);expect(wads.every(w=>w.value>=57&&w.value<=60)).toBe(true);
 expect(moneyWads({x:0,y:0,z:0},35,Math.random)).toHaveLength(2);
 // Each step takes the sine of one random angle across x and the cosine of another across y (native y is browser −z).
 expect(wads[0].position.x).toBeCloseTo(1.5);expect(wads[0].position.z).toBeCloseTo(-1.5);
});
test('the two angles use independent low bytes and the payout uses the next two low bits',()=>{
 // Android 0x4074f0–0x40751c and 0x40754c–0x407560. Native Y is browser −Z.
 const at={x:0,y:0,z:0};
 const first=moneyWads(at,12,randSequence(45,99,3));
 expect(first).toEqual([{position:{x:1.3398364782333374,y:0,z:1.1358132362365723},value:15}]);
 expect(moneyWads(at,12,randSequence(0xfa2d,0x4563,0x1003))).toEqual(first);
});
test('each ground probe starts at the previous height and a miss skips the payout draw',()=>{
 const probes:{x:number;y:number;z:number}[]=[],heights=[4,undefined,1.25];
 const draws=[64,0,3,64,0,0,0,2];
 const cash=new MoneyDrops({add(){}},'money-test:',point=>{
  probes.push({...point});return heights.shift();
 },()=>draws.shift()!/0x10000);
 cash.drop({x:0,y:10,z:0},40);
 expect(probes).toEqual([{x:1.5,y:10,z:-1.5},{x:3,y:4.5,z:-3},{x:3,y:.5,z:-4.5}]);
 expect(cash.snapshot()).toEqual([
  {position:{x:1.5,y:4.5,z:-1.5},value:16,age:0},
  {position:{x:3,y:1.75,z:-4.5},value:15,age:0},
 ]);
 cash.dispose();
});
test.skipIf(!process.env.GTA_CONTENT_DIR)('pedgrp.dat marks the business and casual-rich models',()=>{
 const groups=readPedGroups(readFileSync(`${process.env.GTA_CONTENT_DIR}/data/pedgrp.dat`,'latin1'));
 expect(groups.rich.has('bmyri')).toBe(true);expect(groups.rich.has('wmybu')).toBe(true);expect(groups.rich.has('bmydj')).toBe(false);
});
test('clearing an area removes the cash in it, and passed time ages the rest out',async()=>{
 const {MoneyDrops}=await import('../src/simulation/MoneyDrops');
 const money=new MoneyDrops({add(){}},'money-test:',()=>0,randSequence(64,0,0));
 money.drop({x:0,y:0,z:0},40);money.drop({x:60,y:0,z:0},40);
 const far=money.snapshot().filter(w=>w.position.x>30).length;
 money.removeInSphere({x:0,y:0,z:0},10);
 expect(money.snapshot()).toHaveLength(far);
 money.passTime(360);money.step(0,{position:{x:0,y:0,z:100},alive:true,onFoot:true});
 expect(money.snapshot()).toEqual([]);
});
test('a wad answers IS_MONEY_PICKUP_AT_COORDS within its radius',()=>{
 const drops=new MoneyDrops({add(){}},'',()=>0,randSequence(64,0,0));
 drops.drop({x:0,y:0,z:0},20);
 const [wad]=drops.snapshot();
 expect(drops.anyInSphere(wad.position,.5)).toBe(true);
 expect(drops.anyInSphere({x:wad.position.x+.6,y:wad.position.y,z:wad.position.z},.5)).toBe(false);
});
