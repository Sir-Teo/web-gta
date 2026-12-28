import {expect,test} from 'vitest';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {playerInShadow,playerLightingTotal,playerVisibleInLight} from '../src/world/nativePlayerLighting';
import {NativePointLights} from '../src/world/nativePointLights';

test('09D7 reads a full integer and keeps the player flag across thread termination',()=>{
 const runtime=new ScmRuntime(new Uint8Array(256));
 const run=(hi:number)=>{
  const space=Uint8Array.of(0xd7,9,4,0,5,0,hi,0x4e,0); // player 0, int16, TERMINATE_THIS_SCRIPT
  runtime.start(0,[],{space});
  runtime.process(100,10);
  return runtime.game.playerForceInteriorLighting;
 };
 expect(run(1)).toBe(true); // 256, low byte clear
 expect(run(0)).toBe(false);
});

test('interior lighting bypasses both exterior RGB weights and still adds generated light',()=>{
 const post={pass1:{r:0,g:0,b:0,a:255},pass2:{r:255,g:255,b:255,a:0}};
 const ambient=[.75,0,0];
 expect(playerLightingTotal(ambient,.25,true,post,.125)).toBeCloseTo(.625,6);
 expect(playerLightingTotal(ambient,.25,false,post,.125)).toBeCloseTo(.875,6);
 expect(playerLightingTotal([0,0,0],0,true,post,0)).toBe(0);
});

const origin={x:0,y:0,z:0};
test('generated light uses linear distance before cone and shader slot limits',()=>{
 const pool=new NativePointLights();
 pool.addLights([
  {position:[0,0,0],radius:4,color:[.25,.25,.25]},
  {position:[0,0,2],radius:4,color:[.5,.5,.5],kind:'spot',direction:[0,0,1]},
  {position:[2,0,0],radius:4,color:[1,1,1]},
  {position:[0,0,0],radius:4,color:[1,1,1],kind:'dark'},
 ],[0,0,0]);
 expect(pool.playerLightAt(origin)).toBeCloseTo(1,6);
 pool.reset(0);
 expect(pool.playerLightAt(origin)).toBe(0);
});

test('the dark radar centre requires an on-foot player at or below .05',()=>{
 expect(playerInShadow(Math.fround(.05),false)).toBe(true);
 expect(playerInShadow(.050001,false)).toBe(false);
 expect(playerInShadow(0,true)).toBe(false);
});

test('acquaintance detection uses 3D separation and the strict .3 light boundary',()=>{
 const visible=(light:number,z:number)=>playerVisibleInLight(light,origin,{x:0,y:0,z});
 expect(visible(0,.69)).toBe(true);
 expect(visible(0,.7)).toBe(false);
 expect(visible(.15,8)).toBe(true);
 expect(visible(.15,8.5)).toBe(false);
 expect(visible(Math.fround(.3),30)).toBe(true);
 expect(visible(Math.fround(.3),31)).toBe(false);
 expect(visible(.301,40)).toBe(true);
});
