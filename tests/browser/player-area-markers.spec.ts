import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

interface Press {
 at:number;up:number;aimed:boolean;
 rounds:{at:number;clip:number;held:boolean}[];
}
interface Trace {
 presses:Press[];
 frames:{shots:number;firing:boolean}[];
}

// Android 0x615328–378 crosses fire + 10 ms on the three FLAME rows.
// Only the spray can uses the open window at 0x6153d4–498. A new
// association starts at zero, while an aimed one waits at loop.start.
for(const [id,name] of [[37,'flamethrower'],[38,'minigun'],[41,'spray can'],[42,'extinguisher']] as const)
 test(`${name} waits for the hip marker and follows the game clock on an aimed hold`,async({page},info)=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  await page.keyboard.press('Backquote');
  await page.locator(`[data-weapon="${id}"]`).click();
  await page.waitForFunction(id=>{
   const g=(window as any).__game,w=g.weapons();
   return w.ready&&w.inventory.selected===id&&!w.aiming&&g.sim.player.grounded&&!g.state().terrainHold;
  },id);
  const equipped=await page.evaluate(id=>{
   const g=(window as any).__game,w=g.weapons(),inv=w.inventory,m=g.missionForProfiling(),world=m.runtime.world;
   world.setPedAmmo(1,id,200);
   const trace:Trace=g.areaMarkers={presses:[],frames:[]};
   window.addEventListener('keydown',e=>{
    if(e.code==='ControlLeft'&&!e.repeat)trace.presses.push({at:-1,up:-1,aimed:false,rounds:[]});
   },true);
   window.addEventListener('keyup',e=>{
    if(e.code==='ControlLeft')trace.presses.at(-1)!.up=g.gameTimeMs();
   },true);
   // Timestamp the first processed command, independently of DOM latency.
   const fire=w.fire,sound=w.onSound,step=m.step,before=inv.shots;
   w.fire=function(...args:unknown[]){
    const press=trace.presses.at(-1);
    if(press&&press.at<0){press.at=g.gameTimeMs();press.aimed=w.aiming;}
    return fire.apply(this,args);
   };
   w.onSound=function(event:string,weapon:number,...args:unknown[]){
    if(event==='fire'&&weapon===id)
     trace.presses.at(-1)!.rounds.push({at:g.gameTimeMs(),clip:inv.ammo.get(id).clip,held:w.fireHeld});
    return sound?.call(this,event,weapon,...args);
   };
   m.step=function(...args:unknown[]){
    trace.frames.push({shots:inv.shots-before,firing:world.pedIsShooting(1)});
    return step.apply(this,args);
   };
   return inv.snapshot();
  },id);
  expect(equipped).toMatchObject({id,clip:200,reserve:0,animGroup:id===41?'spraycan':'flame'});
  const settle=()=>page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.gameTimeMs()-g.areaMarkers.presses.at(-1).up>=750;
  });
  await page.keyboard.press('ControlLeft');
  await settle();
  const tap=await page.evaluate(()=>(window as any).__game.areaMarkers.presses[0]) as Press;
  expect(tap.aimed).toBe(false);
  expect(tap.rounds).toHaveLength(1);
  expect(tap.rounds[0]).toMatchObject({clip:199,held:false});
  expect(tap.up).toBeLessThan(tap.rounds[0].at);
  const delay=tap.rounds[0].at-tap.at;
  expect(delay).toBeGreaterThanOrEqual(id===41?399:376);
  expect(delay).toBeLessThanOrEqual(id===41?434:411);
  await page.mouse.move(720,450);
  await page.mouse.down({button:'right'});
  await page.waitForFunction(()=>{
   const g=(window as any).__game,w=g.weapons();
   return w.aiming&&w.gunPoseTime===w.inventory.info().loop.start&&g.render().nativeCharacter.aimBlend>.95;
  },undefined,{timeout:10000});
  await page.keyboard.down('ControlLeft');
  await page.waitForFunction(id=>{
   const g=(window as any).__game,press=g.areaMarkers.presses.at(-1);
   return press.at>=0&&g.gameTimeMs()-press.at>=(id===41?1750:600);
  },id);
  await page.keyboard.up('ControlLeft');
  await settle();
  await page.mouse.up({button:'right'});
  const trace=await page.evaluate(()=>(window as any).__game.areaMarkers) as Trace;
  await info.attach('area-markers.json',{body:JSON.stringify(trace),contentType:'application/json'});
  expect(trace.presses).toHaveLength(2);
  const hold=trace.presses[1];
  expect(hold.aimed).toBe(true);
  expect(hold.rounds.length).toBeGreaterThanOrEqual(id===41?50:17);
  expect(hold.rounds[0].at-hold.at).toBeGreaterThan(0);
  expect(hold.rounds[0].at-hold.at).toBeLessThanOrEqual(34);
  // At frame 46 the spray crosses loop.end and wraps without emitting.
  // The other loops cross their marker and wrap on the very same frame.
  for(const [i,round] of hold.rounds.entries()){
   const frames=i+(id===41?Math.floor(i/45):0);
   expect(Math.abs(round.at-hold.rounds[0].at-frames*1000/30)).toBeLessThanOrEqual(1);
   expect(round.clip).toBe(198-i);
  }
  // Use the control value actually sampled at each marker. The FLAME
  // association finishes its last queued cycle, while spray stops at once.
  expect(hold.rounds.filter(round=>!round.held)).toEqual(id===41?[]:hold.rounds.slice(-1));
  // Every accepted marker, including the tap after release, should be
  // visible exactly once through the script's IS_CHAR_SHOOTING command.
  expect(trace.frames.filter(frame=>frame.firing).map(frame=>frame.shots))
   .toEqual(Array.from({length:1+hold.rounds.length},(_,i)=>i+1));
 });
