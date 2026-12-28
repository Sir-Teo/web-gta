import {test,expect} from '@playwright/test';
import groups from '../../src/audio/native/groupVoices.json' with {type:'json'};
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CJ calls to a trailing recruit at the next 128-frame boundary unless ordered to stay',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>=7000&&g.pedestrians().catalog&&!g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
 });
 await page.evaluate(async()=>{
  const g=(window as any).__game,crowd=g.pedestrians(),p=g.sim.player.position;
  const {stats,playerInfo}=g.missionForProfiling().runtime.game;
  stats.set(68,400);stats.set(64,400);playerInfo.groupStuffDisabled=false;
  const recruit=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   if(!crowd.spawnParkedDriver('FAM1',{x:p.x,y:p.y,z:p.z-2.5},0,1,undefined,resolve))reject(new Error('Could not place the recruit.'));
  });
  if(!recruit)throw new Error('The recruit did not stream in.');
  g.homie=recruit;g.turnPlayer(Math.PI);
 });
 await page.mouse.move(700,450);await page.mouse.down({button:'right'});
 const aiming=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t+120,aiming);
 await page.keyboard.press('KeyG');
 await page.waitForFunction(()=>(window as any).__game.homie.follow);
 await page.mouse.up({button:'right'});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.state().audio.native.groupComments>=2&&!g.missionForProfiling().runtime.world.pedIsTalking(1);
 });
 const boundary=await page.evaluate(async()=>{
  const src='/src/audio/native/NativeSoundManager.ts';
  const {NativeSoundManager}=await import(/* @vite-ignore */ src);
  const proto=NativeSoundManager.prototype,play=proto.playSound;
  const g=(window as any).__game,crowd=g.pedestrians(),p=g.sim.player.position;
  proto.playSound=function(this:any,params:any){
   const result=play.call(this,params);
   if(result&&params.slot===25)g.playerLine={bank:this.bank.loadedBank(25),sound:params.sound};
   return result;
  };
  // Hold the distance fixed across both checks without changing the group's orders.
  const x=p.x-32,z=p.z,y=g.groundAt(x,z,20);
  if(y===null)throw new Error('No ground under the trailing recruit.');
  crowd.placeScriptedPed(g.homie,{x,y,z});g.homie.frozen=true;
  g.distance=()=>{
   const a=g.sim.player.position,b=g.homie.actor.player.position;
   return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  };
  // Record requests before the repeat timer. Ignore the optional delayed NPC reply.
  const say=crowd.onGroupSpeech;
  g.calls=[];
  crowd.onGroupSpeech=(context:number,member?:object,delay=0)=>{
   if(context===157||context===158)g.calls.push({context,frame:g.gameFrame(),distance:g.distance()});
   return say(context,member,delay);
  };
  return (Math.floor(g.gameFrame()/128)+1)*128;
 });
 await page.waitForFunction(frame=>(window as any).__game.gameFrame()>frame,boundary);
 const calls=await page.evaluate(()=>(window as any).__game.calls);
 expect(calls).toHaveLength(1);
 expect(calls[0]).toMatchObject({context:158,frame:boundary});
 expect(calls[0].distance).toBeGreaterThan(20);
 expect(calls[0].distance).toBeLessThan(100);
 await page.waitForFunction(()=>(window as any).__game.playerLine);
 const {bank,sound}=await page.evaluate(()=>(window as any).__game.playerLine);
 expect([698,699]).toContain(bank);
 const [first,last]=groups.ranges[bank as '698'|'699'][158];
 expect(sound).toBeGreaterThanOrEqual(first);expect(sound).toBeLessThanOrEqual(last);
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(1));
 await page.keyboard.press('KeyH');
 await page.waitForFunction(()=>(window as any).__game.homie.holdPosition);
 const next=await page.evaluate(()=>(Math.floor((window as any).__game.gameFrame()/128)+1)*128);
 await page.waitForFunction(frame=>(window as any).__game.gameFrame()>frame,next);
 const held=await page.evaluate(()=>{
  const g=(window as any).__game;
  return {calls:g.calls,distance:g.distance(),members:g.pedestrians().groupRoster().length,stay:g.missionForProfiling().playerGroup.orderedToStay};
 });
 expect(held).toMatchObject({calls,members:1,stay:true});
 expect(held.distance).toBeGreaterThan(20);
 expect(held.distance).toBeLessThan(100);
});
