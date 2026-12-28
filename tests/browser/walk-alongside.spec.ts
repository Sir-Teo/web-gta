import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {readImgEntry,readImgIndex} from '../../src/assets/img';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('HOME_BRAINS 0859 closes a short gap, follows CJ again and stops beyond ten metres',async({page})=>{
 test.setTimeout(120000);
 const file=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const script=await readImgEntry(file,(await readImgIndex(file)).find(e=>e.name.toLowerCase()==='home_brains.scm')!);
 const task=decodeScmInstruction(script,448);
 expect(task.name).toBe('TASK_WALK_ALONGSIDE_CHAR');
 // HMLES normally selects branch 3. Run only this original instruction with its L0 and G12 operands.
 const bytes=[...script.slice(448,task.end),0x4e,0];
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:p.x+2.4,y:-p.z,z:p.y+1}) as number;
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.actor.player.grounded,ped);
 const sample=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(h).actor.player.position,q=g.sim.player.position;
  return {distance:Math.hypot(p.x-q.x,p.z-q.z),status:m.runtime.world.scriptTaskStatus(h,0x859)};
 },ped);
 const start=await sample();
 expect(start.distance).toBeGreaterThan(2);expect(start.distance).toBeLessThan(3);
 expect(await page.evaluate(({bytes,ped})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return r.startStreamed(Uint8Array.from(bytes),-1,[ped]).thread.run(g.gameTimeMs(),20,1);
 },{bytes,ped})).toBe('terminated');
 const checkFollow=async()=>{
  await expect.poll(async()=>(await sample()).distance,{timeout:9000}).toBeLessThan(.95);
  expect((await sample()).status).toBe(1);
 };
 await checkFollow();
 const move=async(x:number)=>page.evaluate(x=>{
  const g=(window as any).__game,z=g.sim.player.position.z;
  g.placePlayer(x,g.groundAt(x,z,20)+.025,z);
 },x);
 await move(2506);
 expect((await sample()).distance).toBeGreaterThan(3);
 await checkFollow();
 await move(2493);
 await expect.poll(async()=>(await sample()).status).toBe(7);
 expect(errors).toEqual([]);
});

test('0859 adjusts the resident and CJ walk clips during a scripted go-to and releases both rates on cancellation',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,q=g.sim.player.position;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:q.x+.85,y:-q.z,z:q.y+1}) as number;
 });
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.groundContactDue&&!p.collisionWait&&p.actor.player.grounded&&!p.air&&!p.landing;
 },ped);
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(h);
  const q=g.sim.player.position,start=g.gameTimeMs(),x=q.x;
  w.setCharHeading(h,90);w.setCharHeading(1,90);
  w.givePedScriptedTask(1,{kind:'goStraightToCoord',x:x-16,y:-q.z,z:-100,speed:4,time:-1},0x05d3);
  w.givePedScriptedTask(h,{kind:'walkAlongsidePed',target:1},0x0859);
  const read=()=>{
   const cj=g.render().nativeCharacter.snapshot(),f=p.view.snapshot();
   return {ms:g.gameTimeMs()-start,cj:cj.moves?.find((clip:any)=>clip.clip==='walk')?.speed,
    action:f.action,walk:f.playbackSpeed,dist:x-g.sim.player.position.x,gap:p.actor.player.position.x-g.sim.player.position.x};
  };
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  let paired=read();
  while(g.gameTimeMs()-start<4200){
   await frame();paired=read();
   if(paired.cj<.97&&paired.walk>1.03)break;
  }
  w.clearPedTasksImmediately(h);
  const until=g.gameTimeMs()+200;
  while(g.gameTimeMs()<until)await frame();
  return {paired,after:read(),errors:g.state().subsystemFaults};
 },ped);
 console.log('alongside pair',JSON.stringify(result));
 expect(result.paired.action).toBe('walk');
 expect(result.paired.dist).toBeGreaterThan(.6);
 expect(result.paired.cj).toBeLessThan(.97);
 expect(result.paired.walk).toBeGreaterThan(1.03);
 expect(result.after.cj).toBe(1);
 expect(result.after.walk).toBe(1);
 expect(result.errors).toEqual([]);
});
