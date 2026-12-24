// Compare loaded mission profiles, including events an SCM edit must leave intact.
// This checks the table and the browser's draws, not the executable's random number generator.
import {deepStrictEqual} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {withSources} from '../port/ts.mjs';

const [apk]=process.argv.slice(2);
if(!apk)throw Error('Pass the local APK path.');
await withSources(async load=>{
 const {readDecisionMaker,makeDecision,RELATIONSHIP}=await load('/src/ped/nativeDecisionMaker.ts');
 const {missionDecisionTemplate}=await load('/src/ped/missionDecisions.ts');
 const {PED_DECISION_MAKER_NAMES,GROUP_DECISION_MAKER_NAMES}=await load('/src/engine/ScmDecisionMakers.ts');
 let rows=0,draws=0;
 // m_empty.ped already ships with the world. The two name tables share MISSION.grp.
 for(const name of new Set([...PED_DECISION_MAKER_NAMES.slice(1),...GROUP_DECISION_MAKER_NAMES])){
  const path='assets/data/decision/allowed/'+name.toLowerCase();
  const reference=readDecisionMaker(execFileSync('unzip',['-p',resolve(apk),path],{encoding:'latin1'}));
  const profile=missionDecisionTemplate(name);
  deepStrictEqual(profile,reference,name);
  for(const event of reference.keys()){
   for(const column of Object.values(RELATIONSHIP))for(const seated of [false,true])for(let i=0;i<100;i++){
    const choose=table=>makeDecision(table,event,column,seated,()=>i/100);
    deepStrictEqual(choose(profile),choose(reference),[name,event,column,seated,i].join(' '));
    draws++;
   }
  }
  rows+=reference.size;
  console.log(name,reference.size,'events');
 }
 console.log(rows,'event rows and',draws,'sampled choices match.');
});
