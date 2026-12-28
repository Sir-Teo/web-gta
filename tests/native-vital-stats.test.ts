import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmRuntime,SCRIPT_SPACE_SIZE} from '../src/engine/ScmRuntime';
import {readActionReactionStats} from '../src/simulation/nativeStatReactions';
import {weaponTraining} from '../src/weapons/weaponTraining';
import {vitalRows,type VitalContext} from '../src/ui/nativeVitalStats';

const reactions=readActionReactionStats(readFileSync('public/play/world/files/data/ar_stats.dat','utf8'));
const rows=(options:Partial<VitalContext>={},value=617)=>vitalRows({
 stats:{get:()=>value},weapon:0,swimming:false,reactions,...options,
});

test('on foot the sixth row appears for gun skill or swimming, with swimming taking precedence',()=>{
 expect(rows().map(r=>r.stat)).toEqual([64,22,23,21,25]);
 expect(rows({weapon:33})).toHaveLength(5);
 expect(rows()[0]).toEqual({stat:64,key:'STAT068',value:617});
 expect(rows({weapon:31,swimming:true}).at(-1)).toEqual({stat:225,key:'STAT225',value:617});
 expect(rows({weapon:31}).at(-1)).toEqual({stat:78,key:'CURWSKL',value:600});
 expect(rows({weapon:32}).at(-1)).toEqual({stat:75,key:'CURWSKL',value:600});
 expect(rows({weapon:32})).toEqual(rows({weapon:28}));
});

test('weapon skill uses the published action-reaction intervals and the strict 999 threshold',()=>{
 const skill=(value:number)=>rows({weapon:23},value).at(-1)?.value;
 // Silenced pistol has 5-point increments and a 20-increment interval.
 expect(skill(99.49)).toBe(0);
 expect(skill(99.5)).toBe(100);
 expect(rows({weapon:24},999).at(-1)?.value).toBe(900);
 expect(rows({weapon:24},999.1).at(-1)?.value).toBe(1000);
});

test('only the stamina row is replaced by a vehicle skill',()=>{
 for(const [vehicle,stat] of [['aircraft',223],['motorbike',229],['bicycle',230],['car',160]] as const){
  expect(rows({vehicle}).map(r=>r.stat)).toEqual([64,stat,23,21,25]);
 }
});

test('0960 belongs to the addressed pad and mission termination restores pad zero alone',()=>{
 const runtime=new ScmRuntime(new Uint8Array(SCRIPT_SPACE_SIZE));
 const disabled=()=>runtime.game.pads.disabled.map(p=>p.displayVitalStats);
 const command=(pad:number,on:number)=>[0x60,9,4,pad,4,on];
 runtime.start(0,[],{mission:true,space:Uint8Array.of(...command(1,0),1,0,4,0,...command(0,0),1,0,4,0,0x4e,0)});
 runtime.process(0,20);expect(disabled()).toEqual([false,true]);
 runtime.process(20,20);expect(disabled()).toEqual([true,true]);
 runtime.process(40,20);expect(disabled()).toEqual([false,true]);
});

test('all ten startup training rates match the shipped table and accept loaded overrides',()=>{
 for(let stat=69;stat<=78;stat++){
  const increment=Math.fround(reactions[stat-57]),interval=Math.fround(reactions[stat-23]);
  expect(weaponTraining(stat)).toEqual({increment,interval});
  expect(weaponTraining(stat,reactions)).toEqual({increment,interval});
 }
 const changed=reactions.slice();
 changed[12]=1.25;changed[46]=12;
 expect(weaponTraining(69,changed)).toEqual({increment:1.25,interval:12});
 expect(weaponTraining(70,changed)).toEqual(weaponTraining(70));
});

test('weapon bars do not lose saved progress while AR_STATS is being read',()=>{
 for(let weapon=22;weapon<=32;weapon++){
  const expected=rows({weapon});
  expect(expected.at(-1)!.value).toBeGreaterThan(0);
  expect(rows({weapon,reactions:undefined})).toEqual(expected);
 }
});
