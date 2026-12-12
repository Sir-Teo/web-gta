import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {nativeSaveEffects,readInitialSavePoints} from '../src/assets/scmSavePoints';

test('the INITIAL mission supplies the thirteen save points active in a new game',()=>{
 const points=readInitialSavePoints(new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm')));
 expect(points).toHaveLength(13);
 expect(points.map(p=>p.slot)).toEqual([...Array(13).keys()]);
 // The underground Verdant Meadows safehouse uses ordinary elevations.
 const below900=points.filter(p=>p.pickup[2]<900),[verdant]=below900;
 expect(below900.map(p=>p.slot)).toEqual([2]);
 expect(verdant.pickup.map(v=>+v.toFixed(3))).toEqual([416.955,2538.813,9.508]);
 expect(verdant.respawn.map(v=>+v.toFixed(3))).toEqual([418.076,2536.771,9.008]);
 expect(+verdant.heading.toFixed(3)).toBe(269.289);
 expect(points.every(p=>Math.hypot(p.respawn[0]-p.pickup[0],p.respawn[1]-p.pickup[1])<6)).toBe(true);
});

test('saving restores health, clears the wanted level and passes six hours',()=>{
 expect(nativeSaveEffects({health:12,maxHealth:100,timeMinutes:22*60+30})).toEqual({health:100,timeMinutes:4*60+30,passedMinutes:360,wanted:0,stamina:450});
 expect(nativeSaveEffects({health:12,maxHealth:100,timeMinutes:0,sprintCapacity:3150}).stamina).toBe(3150);
 // The native cap is 200 even for a raised maximum.
 expect(nativeSaveEffects({health:100,maxHealth:569,timeMinutes:0}).health).toBe(200);
});

test('a Sunday evening save previews Monday and commits the same whole minute through the world clock',async()=>{
 const {commitSaveTime}=await import('../src/simulation/nativeSaveEffects');
 const {Simulation}=await import('../src/simulation/Simulation');
 const RAPIER=(await import('@dimforge/rapier3d-compat')).default;
 await RAPIER.init();
 const sim=new Simulation();
 try{
  sim.timeMinutes=23*60+59.75;sim.weekDay=7;
  const effects=nativeSaveEffects({health:10,maxHealth:100,timeMinutes:sim.timeMinutes});
  const preview=sim.previewPassTime(effects.passedMinutes);
  expect(preview).toEqual({timeMinutes:359,weekDay:1,days:1});
  expect(effects.timeMinutes).toBe(preview.timeMinutes);
  expect([sim.timeMinutes,sim.weekDay]).toEqual([1439.75,7]);
  const events:unknown[]=[];
  commitSaveTime({
   endGangWar:()=>events.push('end'),
   incrementStat:(id,value)=>events.push([id,value]),
   passTime:minutes=>events.push([minutes,sim.passTime(minutes)]),
  },effects.passedMinutes);
  expect(events).toEqual(['end',[136,1],[360,1]]);
  expect([sim.timeMinutes,sim.weekDay]).toEqual([preview.timeMinutes,preview.weekDay]);
 }finally{sim.dispose();}
});
