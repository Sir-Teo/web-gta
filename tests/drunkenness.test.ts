import {expect,test,vi} from 'vitest';
import {ScmRuntime} from '../src/engine/ScmRuntime';

function fixture(){
 const setTimeScale=vi.fn(),runtime=new ScmRuntime(Uint8Array.of(0x4e,0),{fade(){},setTimeScale});
 const info=runtime.game.playerInfo;
 const endThread=(mission:boolean)=>{
  runtime.start(0,[],{mission}); // TERMINATE_THIS_SCRIPT
  runtime.process(0,33);
 };
 return {info,setTimeScale,endThread,step:()=>info.stepDrunkenness(runtime.world)};
}

test('only mission cleanup arms the fade, and another intensity command cancels it',()=>{
 const {info,endThread,step,setTimeScale}=fixture();
 info.setDrunkenness(3);
 endThread(false);
 expect(step()).toBe(3);
 endThread(true);
 expect(info.drunkenness).toBe(3);
 expect(step()).toBe(2);
 info.setDrunkenness(-1);
 expect(step()).toBe(255);
 expect(info.fadeDrunkenness).toBe(0);
 expect(setTimeScale).not.toHaveBeenCalled();
});

test.each([0,1,3])('cleanup at intensity %i restores time only on the final player frame',intensity=>{
 const {info,endThread,step,setTimeScale}=fixture();
 info.setDrunkenness(intensity);
 endThread(true);
 for(let i=intensity-1;i>0;i--)expect(step()).toBe(i);
 expect(info.fadeDrunkenness).toBe(1);
 expect(setTimeScale).not.toHaveBeenCalled();
 expect(step()).toBe(0);
 expect(info.fadeDrunkenness).toBe(0);
 expect(step()).toBe(0);
 expect(setTimeScale).toHaveBeenCalledExactlyOnceWith(1);
});
