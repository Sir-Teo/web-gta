import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// Standard skill weapon.dat rows (start, end, fire) are 6,15,6 and 6,16,7.
// Android 0x615328 adds .01 s to fire. SetAnimLoopInfos quantizes the end
// in 50 Hz ticks and subtracts .006 s. A ready aim is already at frame 6.
const guns=[
 {id:22,name:'Colt',capacity:17,marker:210,period:294},
 {id:27,name:'SPAS-12',capacity:7,marker:243,period:314},
];
interface Timing {
 presses:{at:number;up:number;aimed:boolean}[];
 rounds:{at:number;clip:number;reserve:number;reload:number}[];
}

for(const gun of guns)for(const aim of [false,true])test(
 `${gun.name} ${aim?'aimed release, held repeat and reload':'hip tap fires after release'} follow UseGun markers`,
 async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.game.stats.set(id+47,500),gun.id);
 await page.keyboard.press('Backquote');
 await page.locator(`[data-weapon="${gun.id}"]`).click();
 await page.waitForFunction(id=>{
  const g=(window as any).__game,w=g.weapons();
  return w.ready&&w.inventory.selected===id&&g.sim.player.grounded&&!g.state().terrainHold;
 },gun.id);
 await page.mouse.move(720,450);
 if(aim)await page.mouse.down({button:'right'});
 const start=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
 await page.waitForFunction(({start,aim})=>{
  const g=(window as any).__game;
  return g.gameTimeMs()-start>=400&&g.weapons().aiming===aim&&(!aim||g.render().nativeCharacter.aimBlend>.95);
 },{start,aim});
 const equipped=await page.evaluate(({id,capacity})=>{
  const g=(window as any).__game,w=g.weapons(),inv=w.inventory,world=g.missionForProfiling().runtime.world;
  world.setPedAmmo(1,id,4);
  world.setPedAmmo(1,id,4+capacity);
  const sample:Timing=g.gunTiming={presses:[],rounds:[]};
  window.addEventListener('keydown',e=>{
   if(e.code==='ControlLeft'&&!e.repeat)sample.presses.push({at:-1,up:-1,aimed:false});
  },true);
  window.addEventListener('keyup',e=>{
   if(e.code==='ControlLeft')sample.presses.at(-1)!.up=g.gameTimeMs();
  },true);
  // Timestamp the first processed fire request, avoiding DOM-to-game latency.
  // The fire sound is emitted once per shell even with multiple pellet traces.
  const fire=w.fire,sound=w.onSound;
  w.fire=function(...args:unknown[]){
   const press=sample.presses.at(-1);
   if(press&&press.at<0){press.at=g.gameTimeMs();press.aimed=w.aiming;}
   return fire.apply(this,args);
  };
  w.onSound=function(event:string,weapon:number,...args:unknown[]){
   if(event==='fire'&&weapon===id)
    sample.rounds.push({at:g.gameTimeMs(),...inv.ammo.get(id),reload:inv.reloading});
   return sound?.call(this,event,weapon,...args);
  };
  return inv.snapshot();
 },gun);
 expect(equipped).toMatchObject({id:gun.id,skill:'standard',twin:false,clip:4,reserve:gun.capacity});
 const settle=()=>page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gameTimeMs()-g.gunTiming.presses.at(-1).up>=700;
 });
 await page.keyboard.press('ControlLeft');
 await settle();
 const first=await page.evaluate(()=>(window as any).__game.gunTiming) as Timing;
 if(aim){
  await page.keyboard.down('ControlLeft');
  await page.waitForFunction(()=>(window as any).__game.gunTiming.rounds.length>=2,undefined,{timeout:5000});
  await page.keyboard.up('ControlLeft');
  await settle();
  await page.keyboard.down('ControlLeft');
  await page.waitForFunction(()=>(window as any).__game.weapons().inventory.reloading>0,undefined,{timeout:5000});
  await page.keyboard.up('ControlLeft');
  await page.waitForFunction(()=>!(window as any).__game.weapons().inventory.reloading);
  await page.mouse.up({button:'right'});
 }
 const result=await page.evaluate(()=>{
  const g=(window as any).__game;
  return {timing:g.gunTiming,ammo:g.weapons().inventory.snapshot(),at:g.gameTimeMs()};
 });
 await info.attach('gun-markers.json',{body:JSON.stringify(result),contentType:'application/json'});
 const {presses,rounds}=result.timing as Timing;
 expect(first.rounds).toHaveLength(1);
 expect(presses).toHaveLength(aim?3:1);
 expect(rounds[0]).toMatchObject({clip:3,reserve:gun.capacity,reload:0});
 if(aim){
  expect(presses[1].up).toBeGreaterThanOrEqual(rounds[1].at);
  expect(presses[1].up-rounds[1].at).toBeLessThan(gun.period);
  expect(rounds.map(r=>r.clip)).toEqual([3,2,1,0]);
  expect(rounds[3].at-rounds[2].at).toBeGreaterThanOrEqual(gun.period-1);
  expect(rounds[3].at-rounds[2].at).toBeLessThanOrEqual(gun.period+35);
  expect(rounds[3].reload).toBeGreaterThanOrEqual(1);
  expect(result.at-rounds[3].at).toBeGreaterThanOrEqual(Math.floor(rounds[3].reload*1000)-1);
  expect(result.ammo).toMatchObject({clip:gun.capacity,reserve:0,reloading:0});
 }else expect(presses[0].up).toBeLessThan(rounds[0].at);
 for(const [i,press] of presses.entries()){
  expect(press.aimed).toBe(aim);
  expect(press.at).toBeGreaterThanOrEqual(0);
  expect(press.up).toBeGreaterThanOrEqual(0);
  const elapsed=rounds[i].at-press.at,delay=gun.marker-(aim?200:0);
  expect(elapsed).toBeGreaterThanOrEqual(delay);
  expect(elapsed).toBeLessThanOrEqual(delay+34);
 }
});
