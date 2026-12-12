import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {ScmGameState} from '../src/engine/ScmGameState';
import {previewCalendar,readCalendar,restoreCalendar} from '../src/simulation/checkpointClock';
import {Progression} from '../src/simulation/Progression';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponInventory} from '../src/weapons/Inventory';

beforeAll(async()=>{await RAPIER.init();});

test('saving across New Year and loading twice does not replay midnight or the safehouse visit',()=>{
 const sim=new Simulation();
 try{
  let raw='';
  const storage={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value;}};
  const game=new ScmGameState();
  game.clock.month=12;game.clock.days=31;game.clock.hours=21;game.clock.seconds=35;
  game.clock.store();
  game.stats.set(134,16);game.stats.set(136,5);
  sim.timeMinutes=21*60+35/60;sim.weekDay=7;
  const next=sim.previewPassTime(360);
  const calendar=previewCalendar(game,next);
  expect([game.clock.month,game.clock.days,game.stats.get(134),game.stats.get(136)]).toEqual([12,31,16,5]);
  const location={x:10,y:20,z:30,heading:1,timeMinutes:next.timeMinutes,weekDay:next.weekDay,calendar};
  const progress=new Progression(new WeaponInventory(),sim,storage);
  expect(progress.save({location})).toBe(true);
  const loaded=new Progression(new WeaponInventory(),sim,storage).savedLocation!;
  const resumed=new ScmGameState();
  for(let i=0;i<2;i++){
   restoreCalendar(resumed,loaded.calendar!,loaded.timeMinutes,loaded.weekDay!,1234);
   expect(resumed.clock.follow(180,1)).toBe(0);
   expect(resumed.clock).toMatchObject({month:1,days:1,currentDay:1,hours:3,minutes:0,seconds:0,lastTick:1234});
   expect([resumed.stats.get(134),resumed.stats.get(136)]).toEqual([17,6]);
  }
  resumed.clock.restore();
  expect(resumed.clock).toMatchObject({month:12,days:31,hours:21,seconds:35,currentDay:1});
 }finally{sim.dispose();}
});

test('daytime saves advance the date without booking a midnight',()=>{
 const game=new ScmGameState();
 expect(previewCalendar(game,{timeMinutes:840,weekDay:4,days:0})).toMatchObject({month:1,days:2,daysPassed:0,visits:1});
});

test('old records and invalid counters are ignored, and malformed stored clocks are isolated',()=>{
 const valid={month:5,days:23,visits:2,daysPassed:3};
 expect(readCalendar(undefined)).toBeUndefined();
 for(const invalid of [{month:0},{days:32},{daysPassed:-1},{visits:2**31},{visits:1.5}]){
  expect(readCalendar({...valid,...invalid})).toBeUndefined();
 }
 expect(readCalendar({...valid,stored:{hours:99}})).toEqual(valid);
});
