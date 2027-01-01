import {expect,test,type Page} from '@playwright/test';
import {place,playing,ready,status,visitClub} from './danceClub';
import {tapDanceCues} from './danceInput';
import {hudPointer} from './hudPointer';

test.use({hasTouch:true,isMobile:true,viewport:{width:568,height:320}});

async function danceState(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.namedThread('DANCE'),track=r.game.cutsceneTrack;
  const l=(i:number)=>t?.locals.getInt32(i*4,true);
  const pose=(ped:number,value:number)=>{
   const name=t.text({type:16,value});
   return {name,progress:name?r.world.pedAnimProgress(ped,name):undefined};
  };
  const poses=t&&l(5)>0&&(l(6)===3||l(6)===1)?[pose(1,21196),pose(l(5),21212)]:undefined;
  return {poses,round:l(4),level:r.namedThread('BAR')?.locals.getInt32(15*4,true),phase:l(6),stage:l(7),action:l(18),result:l(22),latch:l(23),timer:l(33),paused:track.paused,
   score:r.globals.getInt32(21184,true),record:r.game.stats.get(156),display:!!r.namedThread('BDISPLY'),
   feedback:[...document.querySelectorAll('.hud-big:not([hidden])')].map(e=>[e.className,e.textContent])};
 });
}

test('club arrows score, a short press stays in play and a hold offers both exits',async({page,browserName},info)=>{
 test.setTimeout(145000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await visitClub(page,true);
 await place(page,488.0048);
 await expect.poll(()=>status(page),{timeout:18000}).toMatchObject(playing);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 const hold=button('Hold to quit'),back=button('Back to dance'),quit=button('Quit');
 await expect(hold).toBeVisible({timeout:15000});
 await expect(button('Up')).toBeVisible();
 const read=()=>danceState(page),pointer=await hudPointer(page,browserName);
 const box=(await hold.boundingBox())!;
 const press=()=>pointer.down(box.x+box.width/2,box.y+box.height/2);
 await press();
 await expect.poll(read,{intervals:[30]}).toMatchObject({phase:1,latch:99});
 await pointer.up();
 await expect.poll(read).toMatchObject({phase:1,latch:5,paused:false});
 console.log('short press',JSON.stringify(await read()));
 expect(await tapDanceCues(page,5)).toBe(5);
 await page.screenshot({path:info.outputPath('dance.png')});
 expect((await read()).score).toBeGreaterThan(0);
 const confirm=async()=>{
  await press();
  await expect(back).toBeVisible({timeout:5000});
  await expect(quit).toBeVisible();
  await expect(button('Up')).toBeHidden();
  await pointer.up();
  await expect.poll(read).toMatchObject({phase:3,paused:true,latch:5});
 };
 await confirm();
 const confirmation=await read(),{score,poses,timer}=confirmation;
 console.log('confirm',JSON.stringify(confirmation));
 await expect(page.locator('.mission-timers .timer-value')).toHaveText(String(score));
 const scoreBox=await page.locator('.mission-timers').boundingBox();
 expect(scoreBox!.x).toBeGreaterThan(page.viewportSize()!.width/2);
 expect(scoreBox!.y+scoreBox!.height).toBeLessThan(page.viewportSize()!.height*.15);
 await page.screenshot({path:info.outputPath('confirm.png')});
 expect(poses).toEqual([expect.objectContaining({progress:expect.any(Number)}),expect.objectContaining({progress:expect.any(Number)})]);
 // Verify both animations stay still across several more game ticks.
 await expect.poll(async()=>(await read()).timer).toBeGreaterThan(timer+300);
 expect((await read()).poses).toEqual(poses);
 await back.tap();
 await expect.poll(read).toMatchObject({phase:1,paused:false,latch:5,score});
 for(const i of [0,1])await expect.poll(async()=>{
  const pose=(await read()).poses?.[i];
  return pose?.progress!==undefined&&(pose.name!==poses![i].name||pose.progress!==poses![i].progress);
 }).toBe(true);
 await expect(hold).toBeVisible();
 await confirm();
 await quit.tap();
 await expect.poll(()=>status(page),{timeout:20000}).toMatchObject(ready);
 console.log('quit',JSON.stringify(await read()));
 await expect(hold).toBeHidden();
 await expect(page.locator('.mission-timers')).toBeHidden();
 await expect.poll(read).toMatchObject({score:0,display:false});
 await pointer.detach();
 expect(errors).toEqual([]);
});

async function observeDancers(page:Page){
 // Count actual clip changes on each body, including after the first
 // sequence wraps. A lost end-of-clip read can strand the partner at idle.
 await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,t=r.namedThread('DANCE'),partner=t.locals.getInt32(20,true);
  const changes=[0,0],last=['',''];
  g.danceMoves=changes;
  const sample=()=>{
   if(r.namedThread('DANCE')!==t)return;
   if(t.locals.getInt32(24,true)===1){
    for(const [i,offset] of [21196,21212].entries()){
     const name=t.text({type:16,value:offset});
     if(name&&last[i]!==name&&r.world.pedAnimProgress(i?partner:1,name)!==undefined){
      changes[i]++;last[i]=name;
     }
    }
   }
   requestAnimationFrame(sample);
  };
  sample();
 });
}

test('full club rounds record the score and advance the difficulty during re-entry',async({page},info)=>{
 const mode=process.env.DANCE_FULL;
 test.skip(mode!=='1'&&mode!=='all','Play one or all club rounds with timed touchscreen input');
 const rounds=mode==='all'?3:1;
 test.setTimeout(360000*rounds);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await visitClub(page,true);
 await place(page,488.0048);
 await expect.poll(()=>status(page),{timeout:18000}).toMatchObject(playing);
 for(let level=0;level<rounds;level++){
  await expect(page.getByRole('button',{name:'Up',exact:true})).toBeVisible({timeout:15000});
  await expect.poll(()=>danceState(page)).toMatchObject({level,round:level+2,phase:1,score:0});
  await observeDancers(page);
  const count=await tapDanceCues(page);
  const moves:number[]=await page.evaluate(()=>(window as any).__game.danceMoves);
  await expect.poll(()=>status(page),{timeout:20000}).toMatchObject(ready);
  const result=await danceState(page);
  console.log('full club round',level+1,'taps',count,'moves',moves,JSON.stringify(result),JSON.stringify(await status(page)));
  await page.screenshot({path:info.outputPath('complete-'+level+'.png')});
  expect(count).toBeGreaterThan(100);
  for(const changes of moves)expect(changes).toBeGreaterThan(60);
  expect(result.score).toBeGreaterThanOrEqual([3500,6000,7500][level]);
  expect(result).toMatchObject({level:level+1,record:result.score,display:false,paused:false});
  await place(page,492);
  await expect.poll(()=>status(page),{timeout:12000}).toMatchObject({...ready,latch:0});
  await place(page,488.0048);
  await expect.poll(()=>status(page),{timeout:18000}).toMatchObject(playing);
  await expect.poll(()=>danceState(page),{timeout:15000}).toMatchObject({level:level+1,score:0,record:result.score,phase:1});
  const next=(await danceState(page)).round;
  if(level<2)expect(next).toBe(level+3);
  else expect([1,2,3,4]).toContain(next);
 }
 expect(errors).toEqual([]);
});
