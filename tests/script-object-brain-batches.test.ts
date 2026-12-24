import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';

const data=(file:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+file));
function casino(){
 const player={x:0,y:0,z:0};
 const machines=Array.from({length:65},(_,i)=>({key:String(i),model:'KB_BANDIT_U',position:[i+1,0,0],heading:0}));
 const host={populationCenter:()=>player,worldObjectsNear:()=>machines};
 const mission=new ScmMission(data('main.scm'),{infoLabels:['TEST'],population:[]} as any,host as any);
 mission.loadStreamedScripts(data('script.img'));
 const {runtime}=mission,scripts=runtime.game.streamedScripts;
 const index=scripts.findStreamedScript('slot_machine'),slot=scripts.at(index);
 runtime.game.scriptBrains.addObjectBrain(slot.indexUsedByScriptFile,'KB_BANDIT_U',100,4,-1);
 runtime.world!.requestStreamedScript!(index);
 expect(slot.memory).toBeDefined();
 const tick=(ms:number)=>(mission as any).processObjectBrains(ms);
 return {mission,runtime,slot,player,tick};
}

test('entering a crowded casino leaves room for the mission and starts nearby machines first',()=>{
 const {mission,runtime,slot,tick}=casino();
 for(let i=0;i<37;i++)runtime.start(0).thread.name='STORY'; // saved scripts before The Meat Business
 tick(0);
 expect(slot.users).toBe(5); // three inside the radius and two from the first background batch
 expect(mission.brainObjectsSnapshot().slice(0,3).every(o=>o.running)).toBe(true);
 runtime.start(0,[],{mission:true}).thread.name='CASINO6';
 const owners=new Set<number>();
 for(let frame=1;frame<=32;frame++){
  for(const {thread} of runtime.active)if(thread.isExternal){
   const handle=thread.locals.getInt32(0,true);
   owners.add(handle);
   if(runtime.game.objects.at(handle).position.x>=4)thread.name='BANDIT';
  }
  // Stand in for the machines ending their own script when CJ is out of range.
  runtime.terminateAllWithName('BANDIT');
  tick(frame*16);
 }
 expect(owners.size).toBe(65);
 expect(slot.users).toBe(3);
 expect(runtime.active).toHaveLength(41);
});

test('leaving before a queued object starts discards it without a script user',()=>{
 const {mission,slot,player,tick}=casino();
 tick(0);
 player.x=200;
 tick(500);
 expect(mission.brainObjectsSnapshot()).toEqual([]);
 for(let frame=1;frame<=32;frame++)tick(500+frame*16);
 expect(slot.users).toBe(5);
});
