import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const dealers=new Map([['bmydrug',28],['wmydrug',29],['hmydrug',30],['bikdrug',254]]);
function bindings(load:(name:string)=>Promise<boolean>){
 const mission=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  pedModelId:(name:string)=>dealers.get(name.toLowerCase()),
  scriptModelAnimation:(id:number)=>id===346?{id,block:'colt45'}:undefined,
  loadScriptAnimationBlock:load,
 } as unknown as ScmMissionWorld);
 const r=mission.runtime;
 // Four consecutive 08E8 instructions from the shipped MAIN.
 r.start(0,[],{space:Uint8Array.from([...script.subarray(59394,59447),0x4e,0])}).thread.run(1000,50,1);
 expect([...r.game.modelAnimFiles]).toEqual([...dealers.values()].map(id=>[id,'DEALER']));
 return {mission,world:r.world!,blocks:r.game.animBlocks};
}

test('MAIN attaches lazily, sharing the archive across script and population owners until both release',async()=>{
 const load=vi.fn(async(_name:string)=>true);
 const {mission,world,blocks}=bindings(load);
 expect(blocks.count).toBe(0);
 world.requestModel!(28);
 world.requestModel!('HMYDRUG');
 expect(mission.ambientPedAnimation('hmydrug',true)).toBe(false);
 expect(world.hasModelLoaded!(28)).toBe(false);
 expect(world.hasModelLoaded!(30)).toBe(false);
 await blocks.flushRequested();
 expect(load.mock.calls).toEqual([['DEALER']]);
 expect(world.hasModelLoaded!('BMYDRUG')).toBe(true);
 expect(mission.ambientPedAnimation('hmydrug',true)).toBe(true);
 world.markModelNotNeeded!(28);
 world.markModelNotNeeded!('HMYDRUG');
 expect(blocks.hasLoaded('dealer')).toBe(true);
 mission.ambientPedAnimation('hmydrug',false);
 expect(blocks.hasLoaded('dealer')).toBe(false);
 world.requestModel!(346);
 expect(world.hasModelLoaded!(346)).toBe(false);
 await blocks.flushRequested();
 expect(load.mock.calls).toEqual([['DEALER'],['colt45']]);
 expect(world.hasModelLoaded!(346)).toBe(true);
});

test('evicting the last dealer while waiting cancels its ownership and permits fresh demand',async()=>{
 let complete!:(ok:boolean)=>void;
 const load=vi.fn(async()=>true).mockImplementationOnce(()=>new Promise(resolve=>complete=resolve));
 const {mission,world,blocks}=bindings(load);
 expect(mission.ambientPedAnimation('wmydrug',true)).toBe(false);
 const pending=blocks.flushRequested();
 await Promise.resolve();
 mission.ambientPedAnimation('wmydrug',false);
 complete(true);
 await pending;
 expect(blocks.hasLoaded('DEALER')).toBe(false);
 world.requestModel!(254);
 expect(world.hasModelLoaded!(254)).toBe(false);
 await blocks.flushRequested();
 expect(load).toHaveBeenCalledTimes(2);
 expect(world.hasModelLoaded!(254)).toBe(true);
});
