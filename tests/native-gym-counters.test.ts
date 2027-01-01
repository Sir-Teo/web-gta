import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {nextLiftButton} from '../src/ui/nativeGymCounters';
import * as gxt from '../src/assets/gxt';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const machines=[
 {name:'gymbench',offset:3175,reps:34952,first:1,weights:[40,60,80,100,120,160,200,240,280,320],labels:[8,9,10,11,12,13,14,15,16,17]},
 {name:'gymdumb',offset:3354,reps:35052,first:0,weights:[20,30,40,50,60,70,80,90,100,110],labels:[26,27,8,29,9,31,10,33,11,35]},
];

async function fixture(machine:typeof machines[number]){
 const mission=new ScmMission(main,{infoLabels:['TEST'],navigation:[],map:[]},{} as ScmMissionWorld);
 const r=mission.runtime,timer=r.game.onscreenTimer;
 const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
 const file=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const entry=(await readImgIndex(file)).find(e=>e.name.toLowerCase()===machine.name+'.scm')!;
 const stream=await readImgEntry(file,entry);
 // Use the published SCRIPT_NAME and adjacent registration pair with their real ScriptSpace addresses.
 const register=(selection:number)=>{
  const code=Uint8Array.of(...stream.subarray(0,11),...stream.subarray(machine.offset,machine.offset+36),0x4e,0);
  const {thread}=r.startStreamed(code);
  if(machine.first)thread.locals.setInt32(21*4,selection,true);
  else globals.setInt32(35056,selection,true);
  thread.run(0,8,1);
  return thread;
 };
 return {mission,timer,register,globals};
}

test.each(machines)('$name registers the selected weight before the first rep and keeps the desktop rows',async machine=>{
 const {mission,timer,register,globals}=await fixture(machine);
 const lookup=vi.spyOn(gxt,'gxtText').mockImplementation(key=>key);
 try{
  for(const [i,weight] of machine.weights.entries()){
   globals.setInt32(7272,73,true);globals.setInt32(machine.reps,0,true);
   const owner=register(i+machine.first);
   // The script resets the selection before it clears the counters. The weight is already latched.
   owner.locals.setInt32(21*4,1,true);globals.setInt32(35056,1,true);
   expect(mission.onscreenDisplay(true)?.counters).toMatchObject([
    {slot:0,key:'GYM1_2',type:0,text:'0',value:0},
    {slot:1,key:'GYM1_72',type:0,text:'GYM1_'+machine.labels[i],value:weight},
   ]);
   expect(globals.getInt32(7272,true)).toBe(73);
   globals.setInt32(machine.reps,2,true);globals.setInt32(7272,42,true);
   expect(mission.onscreenDisplay(true)?.counters.map(c=>c.value)).toEqual([2,weight]);
   expect(mission.onscreenDisplay()?.counters).toMatchObject([
    {slot:0,key:'GYM1_1',type:1,value:42},{slot:1,key:'GYM1_2',type:0,value:2},
   ]);
   timer.interrupt(owner);
   expect(mission.onscreenDisplay(true)).toBeUndefined();
   expect(timer.gymWeight).toBeUndefined();
  }
 }finally{lookup.mockRestore();}
});

test('a rejected counter cannot replace a lift, and a split pair never borrows a weight',async()=>{
 const {mission,timer,register}=await fixture(machines[0]);
 const owner=register(2),other=register(9);
 timer.interrupt(other);
 expect(mission.onscreenDisplay(true)?.counters[1].value).toBe(60);
 timer.clearCounter(34952);
 expect(timer.gymWeight).toBeUndefined();
 register(10);
 expect(mission.onscreenDisplay(true)?.counters.map(c=>c.key)).toEqual(['GYM1_1','GYM1_2']);
 timer.interrupt(owner);
 expect(mission.onscreenDisplay(true)?.counters.map(c=>c.key)).toEqual(['GYM1_2']);
 timer.init();register(11);
 expect(mission.onscreenDisplay(true)?.counters.map(c=>c.key)).toEqual(['GYM1_1','GYM1_2']);
});

test.each(machines)('$name follows the live alternating latch until either row clears',async machine=>{
 const {timer,register}=await fixture(machine);
 const t=register(machine.first);
 expect(timer.gymOwner).toBe(t);
 for(const [state,button] of [[0,'first'],[1,'second'],[2,'second'],[3,'first'],[0,'first']] as const){
  t.locals.setInt32(4*(machine.name==='gymbench'?26:20),state,true);
  expect(nextLiftButton(t)).toBe(button);
 }
 timer.clearCounter(machine.reps);
 expect(timer.gymOwner).toBeUndefined();
 const again=register(machine.first);
 // The power row still belongs to the previous owner.
 expect(timer.gymOwner).toBeUndefined();
 timer.interrupt(t);
 timer.interrupt(again);
 register(machine.first);
 timer.clearCounter(7272);
 expect(timer.gymOwner).toBeUndefined();
});
