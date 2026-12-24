import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const op=(name:string,...args:number[])=>{
 const id=scmOpcode(name);
 return [id&255,id>>8,...args];
};

test('only a stopped foreground mission shows an interruption when the runtime continues',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const inject=async(mission:boolean,fail:boolean,fade=false)=>{
  const code=[
   ...(mission?[
    ...op('SHUT_ALL_CHARS_UP',4,1),
    ...op('SHUT_CHAR_UP_FOR_SCRIPTED_SPEECH',4,1,4,1),
    ...op('START_CHAR_FACIAL_TALK',4,1,5,0x10,0x27),
    ...op('WAIT',5,0xc8,0),
   ]:[]),
   ...(mission&&fail?op('SET_PLAYER_CONTROL',4,0,4,0):[]),
   ...(fade?[0x6a,0x01,5,0xe8,3,4,0]:[]),
   ...(fail?op('DIV_INT_VAR_BY_VAL',2,8,0,4,0):[]),
   0x4e,0,
  ];
  return page.evaluate(({mission,code})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   const start={time:m.elapsed,errors:m.gaveUp.length,passes:r.game.stats.get(147)};
   if(mission)r.game.alreadyRunningAMissionScript=true;
   r.start(0,[],{space:Uint8Array.from(code),mission});
   return start;
  },{mission,code});
 };
 const prompt=page.locator('.prompt');
 for(const [foreground,fail,fade] of [[true,false],[false,true],[true,true],[true,true,true]]){
  const {time,errors,passes}=await inject(foreground,fail,fade);
  if(foreground)await page.waitForFunction(()=>{
   const m=(window as any).__game.missionForProfiling();
   return m.hasFacialTalk&&!m.pedSpeechAllowed();
  },undefined,{timeout:5000});
  await page.waitForFunction(({time,errors})=>{
   const m=(window as any).__game.missionForProfiling();
   return m.elapsed>time+300&&m.gaveUp.length>=errors;
  },{time,errors:errors+Number(fail)},{timeout:10000});
  const result=await page.evaluate(()=>{
   const m=(window as any).__game.missionForProfiling(),r=m.runtime;
   const sim=(window as any).__game.sim;
   return {safe:!sim.playerCanBeDamaged||Object.values(sim.playerProofs??{}).some(Boolean),vulnerable:r.game.playerInfo.canBeDamaged,backOff:r.game.playerInfo.everybodyBackOff,voice:m.pedSpeechAllowed(),talk:m.hasFacialTalk,control:m.playerControl,stopped:!!m.stopped,running:r.game.alreadyRunningAMissionScript,
    passes:r.game.stats.get(147),errors:m.gaveUp.length,last:m.gaveUp.at(-1)?.command};
  });
  console.log('mission exit',JSON.stringify({foreground,fail,result,prompt:await prompt.textContent()}));
  expect(result).toMatchObject({voice:true,talk:false,stopped:false,running:false,passes,errors:errors+Number(fail)});
  if(fail)expect(result.last).toBe('DIV_INT_VAR_BY_VAL');
  if(foreground&&fail){
   expect(result).toMatchObject({control:true,safe:false,vulnerable:true,backOff:false});
   await expect(prompt).toContainText('Mission interrupted');
  }else await expect(prompt).not.toContainText('Mission interrupted');
 }
});

test('only the shop owner releases its control, timer and counter after an interruption',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const fail=op('DIV_INT_VAR_BY_VAL',2,8,0,4,0);
 const shop=[...op('SET_MINIGAME_IN_PROGRESS',4,1),...op('SET_PLAYER_CONTROL',4,0,4,0),
  ...op('DISPLAY_ONSCREEN_TIMER',2,136,127,4,0),
  ...op('DISPLAY_NTH_ONSCREEN_COUNTER_WITH_STRING',2,140,127,4,1,4,1,9,...Array.from('SYN2_63\0',c=>c.charCodeAt(0))),
  ...op('WAIT',5,0x30,0x75),...fail];
 const initial=await page.evaluate(code=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.startStreamed(Uint8Array.from(code));
  return m.gaveUp.length;
 },shop);
 const read=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),game=m.runtime.game;
  return {control:m.playerControl,shop:game.miniGameInProgress,clock:game.onscreenTimer.clock.varId,bar:game.onscreenTimer.counters[0].varId,errors:m.gaveUp.length};
 });
 const held={control:false,shop:true,clock:32648,bar:32652};
 await expect.poll(read).toEqual({...held,errors:initial});
 // The desktop command supplies no clock label. The health bar is a separate row.
 const timers=page.locator('.mission-timers');
 await expect(timers.locator('.timer-row')).toHaveCount(2);
 await expect(timers.locator('.timer-label').first()).toHaveText('');
 await expect(timers.locator('.timer-bar')).toBeVisible();
 await page.evaluate(code=>{(window as any).__game.missionForProfiling().runtime.startStreamed(Uint8Array.from(code));},fail);
 await expect.poll(read).toEqual({...held,errors:initial+1});
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.miniGameOwner.wakeTime=0;});
 await expect.poll(read).toEqual({control:true,shop:false,clock:0,bar:0,errors:initial+2});
 await expect(timers).toBeHidden();
});
