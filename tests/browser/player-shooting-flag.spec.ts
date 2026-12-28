import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

interface Sample {
 at:number;shot:boolean;rounds:number;hand:string;clip:number;reloading:boolean;
}

for(const mode of ['tap','hold','interrupt'] as const)test(
 `IS_CHAR_SHOOTING follows CJ's accepted twin pistol rounds during ${mode}`,
 async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.stats.set(69,999));
 await page.keyboard.press('Backquote');
 await page.locator('[data-weapon="22"]').click();
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return w.ready&&w.inventory.selected===22&&g.sim.player.grounded&&!g.state().terrainHold;
 });
 await page.mouse.move(720,450);
 await page.mouse.down({button:'right'});
 const start=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
 await page.waitForFunction(start=>{
  const g=(window as any).__game;
  return g.gameTimeMs()-start>=350&&g.weapons().aiming&&g.render().nativeCharacter.aimBlend>.95;
 },start);
 const equipped=await page.evaluate(mode=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,w=g.weapons(),inv=w.inventory;
  world.setPedAmmo(1,22,2);
  world.setPedAmmo(1,22,36);
  const observation=g.playerShots={samples:[] as Sample[],up:-1,cleared:-1};
  window.addEventListener('keyup',e=>{if(e.code==='ControlLeft')observation.up=g.gameTimeMs();},true);
  const before=inv.shots,step=m.step;
  // Sample the actual IS_CHAR_SHOOTING binding (0x41b470) once per SCM tick.
  // The 60 Hz physics steps can fire between the 30 Hz mission updates.
  m.step=function(...args:unknown[]){
   const rounds=inv.shots-before;
   observation.samples.push({at:g.gameTimeMs(),shot:world.pedIsShooting(1),rounds,
    hand:w.lastHand,clip:inv.ammo.get(22).clip,reloading:inv.reloading>0});
   const result=step.apply(this,args);
   if(mode==='interrupt'&&rounds===1&&observation.cleared<0){
    world.clearPedTasksImmediately(1);
    observation.cleared=g.gameTimeMs();
   }
   return result;
  };
  return inv.snapshot();
 },mode);
 expect(equipped).toMatchObject({id:22,twin:true,clip:2,reserve:34});
 if(mode==='hold')await page.keyboard.down('ControlLeft');
 else await page.keyboard.press('ControlLeft');
 await page.waitForFunction(()=>{
  const {samples}=(window as any).__game.playerShots;
  const first=samples.find((s:Sample)=>s.rounds>0);
  return first&&samples.at(-1).at-first.at>=800;
 },undefined,{timeout:8000});
 if(mode==='hold')await page.keyboard.up('ControlLeft');
 await page.mouse.up({button:'right'});
 const data=await page.evaluate(()=>(window as any).__game.playerShots) as {samples:Sample[];up:number;cleared:number};
 await info.attach('player-shooting.json',{body:JSON.stringify(data),contentType:'application/json'});
 const {samples,up,cleared}=data;
 expect(up).toBeGreaterThanOrEqual(0);
 const fire=samples.filter((s,i)=>s.rounds>(samples[i-1]?.rounds??0));
 expect(fire.map(s=>s.hand)).toEqual(mode==='interrupt'?['right']:['right','left']);
 expect(fire[0]).toMatchObject({clip:1,reloading:false});
 if(mode==='interrupt'){
  expect(cleared).toBe(fire[0].at);
  expect(samples.at(-1)).toMatchObject({clip:1,reloading:false});
 }else{
  expect(fire[1]).toMatchObject({clip:0,reloading:true});
  expect(fire[1].at-fire[0].at).toBeGreaterThanOrEqual(163);
  if(mode==='tap')expect(up).toBeLessThan(fire[1].at);
  else expect(samples.filter(s=>s.at>fire[1].at&&s.at<=up&&s.reloading).length).toBeGreaterThan(10);
 }
 // Exactly one true tick per round, including a shot after key release or
 // the last one immediately before reloading. Held input alone is silent.
 expect(samples.filter(s=>s.shot).map(s=>s.at)).toEqual(fire.map(s=>s.at));
});
