import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

test('080A waits at the command, then transforms the trigger with the current object matrix',()=>{
 let point:[number,number,number]|null|undefined;
 const modelTriggerPoint=vi.fn(()=>point);
 const {runtime}=new ScmMission(main,{infoLabels:['TEST'],population:[]} as any,{modelTriggerPoint} as unknown as ScmMissionWorld);
 const objects=runtime.game.objects,hoop=objects.create('BSKBALLHUB_LAX01',{x:1,y:2,z:3},{external:true,missionCleanup:false});
 // basketb.scm +876. Read trigger 2 on l0 into l2, l3, l4, followed by WAIT 0.
 const op=[0x0a,8,3,0,0,4,2,3,2,0,3,3,0,3,4,0,1,0,4,0];
 const {thread}=runtime.start(0,[],{space:Uint8Array.from([...op,...op])});
 thread.locals.setInt32(0,hoop.handle,true);
 for(let i=2;i<=4;i++)thread.locals.setFloat32(i*4,-1,true);
 const coords=()=>[2,3,4].map(i=>thread.locals.getFloat32(i*4,true));
 expect(thread.run(1)).toBe('waiting');
 expect(thread.ip).toBe(0);
 expect(coords()).toEqual([-1,-1,-1]);
 expect(modelTriggerPoint).toHaveBeenCalledWith(hoop.model,2);
 objects.setPosition(hoop.handle,{x:20,y:30,z:40});
 hoop.matrix={right:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},up:{x:1,y:0,z:0}};
 point=[2,3,4];
 expect(thread.run(2)).toBe('waiting');
 expect(thread.ip).toBe(op.length);
 expect(coords()).toEqual([24,32,43]);
 point=null;
 expect(thread.run(3)).toBe('waiting');
 expect(coords()).toEqual([0,0,0]);
});
