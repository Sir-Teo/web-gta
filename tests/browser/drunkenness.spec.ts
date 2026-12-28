import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('interrupting SWEET1B fades the camera by one intensity unit per game frame and restores time',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,info=r.game.playerInfo,view=g.render();
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Run the packaged SET_PLAYER_DRUNKENNESS 100. Interrupt this mission
  // during WAIT, before either of its explicit reset commands can run.
  const space=Uint8Array.of(...bytes.subarray(516726,516733),1,0,5,0x10,0x27,0x4e,0);
  const {thread}=r.start(0,[],{space,mission:true});
  thread.name='SWAY';
  thread.run(g.gameTimeMs(),20,0);
  const fixed=()=>{
   r.game.camera.setCamPositionForFixedMode({x:2490,y:-1667,z:14},{x:0,y:0,z:0});
   r.game.camera.takeControlNoEntity({x:2490,y:-1650,z:14},2,1);
  };
  const read=()=>{
   const p=view.camera.position;
   return {value:info.drunkenness as number,fading:info.fadeDrunkenness as number,
    radius:Math.hypot(p.x-2490,p.y-14),scale:g.state().cheats.timeScale as number};
  };
  const wait=async(ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<end)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  };
  fixed();
  await wait(300);
  const held=read();
  r.world.setTimeScale(.75);
  r.terminateAllWithName('SWAY');
  // Cleanup also restores the camera. Reapply the identical shot so the
  // radius below comes solely from the effect, independent of its phase.
  fixed();
  const initial=read(),frames:number[]=[],camera=view.drunkCamera,advance=camera.advance;
  camera.advance=function(value:number){frames.push(value);advance.call(this,value);};
  try{
   await wait(1500);
   const middle=read();
   await wait(2100);
   return {held,initial,middle,end:read(),frames};
  }finally{camera.advance=advance;}
 });
 console.log('SWEET1B interrupted',JSON.stringify({...result,frames:result.frames.length}));
 expect(result.held).toMatchObject({value:100,fading:0});
 expect(result.held.radius).toBeCloseTo(.02*100/255,6);
 expect(result.initial).toMatchObject({value:100,fading:1,scale:.75});
 expect(result.middle.value).toBeGreaterThan(40);
 expect(result.middle.value).toBeLessThanOrEqual(56);
 expect(result.middle.scale).toBe(.75);
 expect(result.middle.radius).toBeCloseTo(.02*result.middle.value/255,6);
 expect(result.frames.slice(0,100)).toEqual(Array.from({length:100},(_,i)=>99-i));
 expect(result.end).toMatchObject({value:0,fading:0,scale:1});
 expect(result.end.radius).toBeLessThan(.000001);
});
