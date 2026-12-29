import {captureParkedCars,prepareParkedCars} from '../src/simulation/parkedCarCheckpoint';
import {parkedHeading} from '../src/simulation/WorldFleet';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';
import {ScmGameState} from '../src/engine/ScmGameState';

test('a script generator reaches the fleet facing its own heading, off until switched on, and never counts its spawns down',()=>{
 const game=new ScmGameState();
 const index=game.carGenerators.create({position:[1,2,3],angle:90,modelId:400,primaryColour:-1,secondaryColour:-1,forceSpawn:false,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0},0);
 const records=(ScmMission.prototype as any).scriptCarGenerators.call({runtime:{game}});
 // Packed to a byte once (64 of 256), unpacked once: a quarter turn.
 expect(records[0].angle).toBeCloseTo(Math.PI/2,6);
 expect(records[0].generateCount()).toBe(0);
 game.carGenerators.switch(index,2,0);
 expect(records[0].generateCount()).toBe(2);
 // DoInternalProcessing's decrement compares the unsigned count with a signed -1, so it never runs.
 expect(records[0].spent).toBeUndefined();
 game.carGenerators.switch(index,101,0);expect(records[0].generateCount()).toBe(0xffff);
});

test('the Boat School bronze Marquis keeps its packed placement and ownership through reload',()=>{
 const spec={modelId:484,position:[-2227.1044921875,2445.775634765625,0] as const,angle:229.37710571289062,
  primaryColour:-1,secondaryColour:-1,forceSpawn:true,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:10000};
 const game=new ScmGameState(),pool=game.carGenerators,slot=pool.create(spec,0);
 // INITIAL +7351 creates the Marquis, BOAT +38511 enables it and transfers ownership.
 pool.switch(slot,101,200);pool.setHasBeenOwned(slot,true);
 const read=()=>ScmMission.prototype.scriptCarGenerators.call({runtime:{game}} as ScmMission)[0];
 const expected=Math.fround(163*Math.fround(Math.PI/128));
 expect(read().position).toEqual([-2227,2445.75,0]);
 expect(read().angle).toBe(expected);
 const data=captureParkedCars(pool,200);
 // Earlier browser slots stored the original floats but the same packed angle byte.
 data.rows[0][4]=spec.position[0];data.rows[0][5]=spec.position[1];
 prepareParkedCars(data)(pool,1000);
 const restored=read();
 expect(restored.position).toEqual([-2227,2445.75,0]);
 expect(parkedHeading(restored)).toBe(expected);
 // Raw IPL radians still use the fleet's normal conversion.
 expect(parkedHeading({...restored,source:'test.ipl',angle:1})).toBe(40*Math.PI/128);
 expect(restored.alreadyOwned()).toBe(true);
 expect(restored.generateCount()).toBe(0xffff);
});

test('generator headings wrap before native float conversion and coordinates saturate to signed eighths',()=>{
 const game=new ScmGameState(),pool=game.carGenerators;
 for(const [angle,packed] of [[-1,255],[359,255],[719,255],[225,159],[360,0],[0,0]]){
  const slot=pool.create({position:[-6000,6000,-.124],angle,modelId:434,
   primaryColour:-1,secondaryColour:15,forceSpawn:true,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:10000},0);
  expect(pool.at(slot).angle&255).toBe(packed);
  expect(pool.at(slot).position).toEqual([-4096,4095.875,0]);
 }
});
