import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {readImgEntry,readImgIndex} from '../../src/assets/img';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [key,reply,terminal] of [['KeyY',249,'GF_2C'],['KeyN',250,'GF_2B']] as const){
 test(`Helena's gf_meeting greeting, CJ's ${reply} reply and ${terminal} play their recorded speech`,async({page})=>{
  test.setTimeout(120000);
  const archive=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
  const script=await readImgEntry(archive,(await readImgIndex(archive)).find(e=>e.name.toLowerCase()==='gf_meeting.scm')!);
  // Keep the three text labels for model 191 and the original stand/registration commands.
  // Stop before the location-specific script disables the conversation for its eligibility checks.
  expect(decodeScmInstruction(script,3572).name).toBe('SET_UP_CONVERSATION_NODE_WITH_SPEECH');
  const bytes=[...script.slice(3114,3156),...script.slice(3509,3610),0x4e,0];
  const banks:string[]=[];
  page.on('response',r=>{
   if(r.ok()&&r.url().includes('/play/audio/conversation-')&&r.url().endsWith('.bin'))banks.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);await stageGroveStreet(page);
  const handle=await page.evaluate(()=>{
   const g=(window as any).__game,p=g.sim.player.position;
   return g.missionForProfiling().peds.create(5,'GUNGRL3',{x:p.x+6,y:-p.z,z:p.y});
  });
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),handle);
  const setup=await page.evaluate(({bytes,handle})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const {thread}=r.startStreamed(Uint8Array.from(bytes),-1,[...Array(15).fill(0),handle]);
   const status=thread.run(g.gameTimeMs(),30,1);
   return {status,lines:r.game.conversations.forPed(handle)?.nodes,initial:g.state().audio.native.conversationComments};
  },{bytes,handle});
  expect(setup.status).toBe('terminated');
  expect(setup.lines).toMatchObject([{name:'GF_2A',speech:318,speechYes:249,speechNo:250},
   {name:'GF_2C',speech:320},{name:'GF_2B',speech:319}]);
  // Stay outside the four-metre range until the native ten-second greeting condition is met.
  await page.waitForFunction(h=>{
   const m=(window as any).__game.missionForProfiling(),c=m.runtime.game.conversations.forPed(h);
   return c?.enabled&&!c.inPosition&&m.clockMs>c.lastCloseEnough+10000;
  },handle);
  await page.evaluate(h=>{
   const g=(window as any).__game,{position,heading}=g.missionForProfiling().peds.entity(h).actor.player;
   const x=position.x+Math.sin(heading)*1.8,z=position.z+Math.cos(heading)*1.8;
   g.placePlayer(x,g.groundAt(x,z,position.y+3)+.03,z);g.turnPlayer(heading+Math.PI);
  },handle);
  const read=()=>page.evaluate(h=>{
   const g=(window as any).__game,c=g.missionForProfiling().runtime.game.conversations.forPed(h);
   return {status:c?.status,node:c?.currentNode,played:g.state().audio.native.conversationComments};
  },handle);
  await expect.poll(read,{timeout:15000}).toEqual({status:3,node:'GF_2A',played:setup.initial+1});
  await page.keyboard.press(key);
  await expect.poll(read,{timeout:4000}).toEqual({status:1,node:terminal,played:setup.initial+2});
  await expect.poll(read,{timeout:10000}).toMatchObject({node:terminal,played:setup.initial+3});
  console.log('GFMEET',key,await read(),banks);
  expect(banks).toContain('/play/audio/conversation-gfd/bank-417.bin');
  expect(banks).toContainEqual(expect.stringMatching(/^\/play\/audio\/conversation-player\/bank-70[0189]\.bin$/));
  expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
 });
}
