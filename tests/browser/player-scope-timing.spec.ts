import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function advance(page:Page,ms:number){
 const until=await page.evaluate(ms=>(window as any).__game.gameTimeMs()+ms,ms);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,until);
}

interface Trigger {
 at:number;mode:string;ready:boolean;press:number;reload:number;ammo:number;
}

// Fire 0x6fa2d0 sets the camera deadline 1100 ms ahead. Other weapons
// reload after 1000 ms, with ProcessPlayerWeapon preceding the refill.
// Deliver real key edges on consecutive ticks, even on a batched render.
async function retryBoundary(page:Page,id:number){
 return page.evaluate(async id=>{
  const g=(window as any).__game,w=g.weapons(),timing=g.scopeTiming,canvas=g.render().canvas;
  const tick=w.tick,fire=w.fire,from=timing.shots.at(-1).at,deadline=id===43?1100:1000;
  const attempts:number[]=[],accepted:number[]=[];
  w.fire=function(...args:unknown[]){
   const ok=fire.apply(this,args);
   if(ok)accepted.push(g.gameTimeMs()-from);
   return ok;
  };
  w.tick=function(...args:unknown[]){
   const result=tick.apply(this,args),elapsed=g.gameTimeMs()-from;
   if(attempts.length<(id===43?2:3)&&elapsed>=deadline){
    attempts.push(elapsed);
    for(const type of ['keydown','keyup'])canvas.dispatchEvent(new KeyboardEvent(type,{code:'ControlLeft',bubbles:true}));
   }
   return result;
  };
  try{
   while(g.gameTimeMs()-from<1300)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  }finally{w.tick=tick;w.fire=fire;}
  return {attempts,accepted,fired:timing.shots.at(-1).at-from};
 },id);
}

async function read(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),inv=w.inventory.snapshot();
  return {at:g.gameTimeMs(),selected:inv.id,ammo:inv.clip+inv.reserve,reload:inv.reloading,mode:w.firstPerson??null,
   photos:g.scopeTiming.photos as number,rounds:inv.shots-g.scopeTiming.before,shots:g.scopeTiming.shots as Trigger[]};
 });
}

async function equip(page:Page,id:number){
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  await page.keyboard.press('Backquote');
  await page.locator(`[data-weapon="${id}"]`).click();
  await page.waitForFunction(id=>{
   const g=(window as any).__game,w=g.weapons();
   return w.ready&&w.inventory.selected===id&&g.sim.player.grounded&&!g.state().terrainHold;
  },id);
  await page.mouse.move(720,450);
  await page.evaluate(id=>{
   const g=(window as any).__game,w=g.weapons(),world=g.missionForProfiling().runtime.world;
   world.setPedAmmo(1,id,12);
   g.turnPlayer(Math.PI/2);
   const sample=g.scopeTiming={shots:[] as Trigger[],before:w.inventory.shots,photos:0};
   const fire=w.fire,sound=w.onSound,photo=w.onPhotograph;
   let press=-1;
   window.addEventListener('keydown',e=>{if(e.code==='ControlLeft'&&!e.repeat)press=-1;},true);
   w.fire=function(...args:unknown[]){
    if(press<0)press=g.gameTimeMs();
    return fire.apply(this,args);
   };
   w.onSound=function(event:string,weapon:number,...args:unknown[]){
    if(event==='fire'&&weapon===id){
     const a=w.inventory.ammo.get(id);
     sample.shots.push({at:g.gameTimeMs(),mode:w.firstPerson,ready:g.render().firstPersonReady,
      press,reload:w.inventory.reloading,ammo:a.clip+a.reserve});
    }
    return sound?.call(this,event,weapon,...args);
   };
   w.onPhotograph=function(...args:unknown[]){sample.photos++;return photo?.apply(this,args);};
  },id);
}

for(const [id,mode] of [[34,'sniper'],[35,'rocket'],[36,'rocketHs'],[43,'camera']] as const){
 test(`${mode} requires a fresh fire press after sight entry and recovery`,async({page},info)=>{
  await equip(page,id);
  await page.evaluate(()=>{
   // Both inputs hit the same step. ProcessPlayerWeapon returns after
   // SetNewPlayerWeaponMode, before it can consume a firing command.
   const canvas=document.querySelector('canvas')!;
   canvas.focus();
   canvas.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true}));
   for(const type of ['keydown','keyup'])canvas.dispatchEvent(new KeyboardEvent(type,{code:'ControlLeft',bubbles:true}));
  });
  await advance(page,1200);
  const entry=await read(page);
  await page.evaluate(()=>document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true})));
  await page.waitForFunction(()=>!(window as any).__game.render().firstPerson);
  await page.keyboard.down('ControlLeft');
  await advance(page,500);
  const hip=await read(page);
  await page.mouse.down({button:'right'});
  await advance(page,750);
  const enteringHeld=await read(page);
  await page.keyboard.up('ControlLeft');
  await advance(page,650);
  await page.keyboard.down('ControlLeft');
  await advance(page,1700);
  const held=await read(page);
  await page.keyboard.up('ControlLeft');
  await advance(page,650);
  await page.keyboard.press('ControlLeft');
  await advance(page,650);
  const fresh=await read(page);
  const boundary=fresh.shots.length===2?await retryBoundary(page,id):undefined;
  await page.mouse.up({button:'right'});
  await advance(page,300);
  const released=await read(page);
  await info.attach('scope-timing.json',{body:JSON.stringify({entry,hip,enteringHeld,held,fresh,boundary,released}),contentType:'application/json'});
  expect(entry).toMatchObject({mode,selected:id,shots:[],ammo:12});
  expect(hip).toMatchObject({mode:null,shots:[],ammo:12});
  expect(enteringHeld).toMatchObject({mode,shots:[],ammo:12});
  expect(held).toMatchObject({mode,rounds:1,reload:0,ammo:11});
  expect(held.shots).toHaveLength(1);
  expect(fresh).toMatchObject({mode,rounds:2,ammo:10,photos:id===43?2:0});
  expect(fresh.shots).toHaveLength(2);
  for(const shot of fresh.shots){
   expect(shot).toMatchObject({mode,ready:true,reload:id===43?0:1});
   // The sniper and launchers fire one frame past the ready pose plus .01s.
   // The camera shutter runs on the accepted press itself.
   if(id===43)expect(shot.at-shot.press).toBe(0);
   else {
    expect(shot.at-shot.press).toBeGreaterThanOrEqual(43);
    expect(shot.at-shot.press).toBeLessThanOrEqual(77);
   }
  }
  const deadline=id===43?1100:1000;
  expect(boundary!.attempts).toHaveLength(id===43?2:3);
  expect(boundary!.attempts[0]).toBe(deadline);
  expect(boundary!.attempts[1]).toBeGreaterThan(deadline);
  expect(boundary!.accepted).toEqual([boundary!.attempts.at(-1)]);
  expect(Math.abs(boundary!.fired-boundary!.accepted[0]-(id===43?0:50))).toBeLessThanOrEqual(1);
  expect(released).toMatchObject({selected:id,mode:null,rounds:3,ammo:9,photos:id===43?3:0});
 });

 if(id===43)continue;
 test(`${mode} fires from a cold start on the first step with the sight ready`,async({page},info)=>{
  await equip(page,id);
  await page.evaluate(()=>{
   const g=(window as any).__game,w=g.weapons(),tick=w.tick,view=g.render();
   // A render can cover several physics ticks. Deliver the key just before
   // the first weapon update with the new camera, while no AIM exists.
   w.tick=function(...args:unknown[]){
    if(view.firstPersonReady){
     w.tick=tick;
     g.firstScopeStep={at:g.gameTimeMs(),pose:w.gunPoseTime??null};
     for(const type of ['keydown','keyup'])view.canvas.dispatchEvent(new KeyboardEvent(type,{code:'ControlLeft',bubbles:true}));
    }
    return tick.apply(this,args);
   };
  });
  await page.mouse.down({button:'right'});
  await page.waitForFunction(()=>(window as any).__game.firstScopeStep);
  await advance(page,650);
  const first=await page.evaluate(()=>(window as any).__game.firstScopeStep),result=await read(page);
  await page.mouse.up({button:'right'});
  await info.attach('scope-cold.json',{body:JSON.stringify({first,result}),contentType:'application/json'});
  expect(first.pose).toBeNull();
  expect(result).toMatchObject({mode,rounds:1,ammo:11});
  expect(result.shots).toHaveLength(1);
  expect(result.shots[0]).toMatchObject({mode,press:first.at,ready:true});
  // Fire markers at frame 7 or 12 + .01 s cross on ticks 15 and 25.
  expect(Math.abs(result.shots[0].at-first.at-(id===34?250:417))).toBeLessThanOrEqual(1);
 });

 test(`${mode} ignores a tap while raising aim and checks the camera again at release`,async({page},info)=>{
  await equip(page,id);
  // Slow game time puts separate browser frames between the press and
  // the marker. The controls, 60 Hz physics and gun animation run normally.
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setTimeScale(.125));
  await page.mouse.down({button:'right'});
  await page.waitForFunction(()=>(window as any).__game.render().firstPersonReady);
  await advance(page,50);
  const pose=await page.evaluate(()=>(window as any).__game.weapons().gunPoseTime as number);
  await page.keyboard.press('ControlLeft');
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setTimeScale(1));
  await advance(page,650);
  const raising=await read(page);
  await page.evaluate(()=>{
   const g=(window as any).__game,w=g.weapons(),f=w.fire,trace=w.onTrace;
   g.missionForProfiling().runtime.world.setTimeScale(.125);
   const state=g.scopeExit={traces:0,pressed:-1};
   w.fire=function(...args:unknown[]){
    const ok=f.apply(this,args);
    if(ok&&state.pressed<0)state.pressed=g.gameTimeMs();
    return ok;
   };
   w.onTrace=function(...args:unknown[]){
    if(args[2]==='player')state.traces++;
    return trace?.apply(this,args);
   };
  });
  await page.keyboard.press('ControlLeft');
  await page.waitForFunction(()=>(window as any).__game.scopeExit.pressed>=0,undefined,{timeout:4000});
  await page.mouse.up({button:'right'});
  await page.waitForFunction(()=>!(window as any).__game.render().firstPerson);
  const exit=await page.evaluate(()=>{
   const g=(window as any).__game;
   g.missionForProfiling().runtime.world.setTimeScale(1);
   return g.gameTimeMs() as number;
  });
  await advance(page,500);
  const after=await read(page);
  const {pressed,traces}=await page.evaluate(()=>(window as any).__game.scopeExit);
  await info.attach('scope-exit.json',{body:JSON.stringify({pose,raising,pressed,exit,traces,after}),contentType:'application/json'});
  expect(pose).toBeGreaterThan(0);
  expect(pose).toBeLessThan(.2);
  expect(raising).toMatchObject({mode,rounds:0,ammo:12,shots:[]});
  expect(exit-pressed).toBeLessThan(43);
  // With the sight gone, the sniper uses FireInstantHit. Both rocket
  // launchers require their camera at FireProjectile and keep the round.
  expect(after).toMatchObject({mode:null,rounds:id===34?1:0,ammo:id===34?11:12});
  expect(traces).toBe(id===34?1:0);
 });
}

test.describe('phone scope',()=>{
 test.use({hasTouch:true,viewport:{width:844,height:390}});
 test('the Greenwood gunner can steer a burst with one Fire swipe and release it',async({page,context,browserName})=>{
  test.skip(browserName!=='chromium','The continuous touch gesture uses Chrome DevTools Protocol');
  test.setTimeout(90000);
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
  await endStoryMission(page);await stageGroveStreet(page);
  const car=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
   return m.vehicles.create(492,{x:p.x+5,y:p.y,z:-100},0);
  });
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
  // DRUGS4 at 1139192 and 1147743 mounts the rifle above the rear seats.
  await page.evaluate(h=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.freezeVehiclePosition(h,true);
   w.attachPedToCar(1,h,{x:0,y:-.5,z:.8},2,2*Math.PI,30);
  },car);
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.render().attachedAim&&g.render().firstPersonReady&&g.weapons().ready&&g.weapons().inventory.selected===30;
  });
  // The mounted view keeps the foot controls. It has no sniper zoom pad.
  await expect(page.locator('.touch-controls')).toHaveAttribute('data-mode','foot');
  const cdp=await context.newCDPSession(page);
  const box=(await page.getByRole('button',{name:'Fire',exact:true}).boundingBox())!;
  const finger={id:4,x:box.x+box.width/2,y:box.y+box.height/2};
  const sample=()=>page.evaluate(()=>{
   const g=(window as any).__game;
   return {shots:g.weapons().inventory.shots,yaw:g.render().yaw};
  });
  const before=await sample();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});
  try{
   await advance(page,350);
   const held=await sample();
   expect(held.shots).toBeGreaterThan(before.shots);
   for(let i=1;i<=4;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...finger,x:finger.x-18*i}]});
    await advance(page,90);
   }
   const moved=await sample(),delta=moved.yaw-held.yaw;
   expect(Math.atan2(Math.sin(delta),Math.cos(delta))).toBeGreaterThan(.25);
   expect(moved.shots).toBeGreaterThan(held.shots);
  }finally{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await advance(page,300);
  const released=await sample();
  await advance(page,450);
  expect((await sample()).shots).toBe(released.shots);
 });
 test('the sniper fire widget delivers one shot per press while aim stays latched',async({page,context})=>{
  test.setTimeout(90000);
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  const before=await page.evaluate(()=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
   w.givePedWeapon(1,34,8);w.setPedCurrentWeapon(1,34);
   return w.pedWeaponAmmo(1,34) as number;
  });
  await page.waitForFunction(()=>{
   const w=(window as any).__game.weapons();
   return w.ready&&w.inventory.selected===34;
  });
  const aim=page.locator('.touch-button.aim'),fire=page.locator('.touch-button.fire:not([hidden])');
  await aim.tap();
  await expect(page.locator('.touch-controls')).toHaveAttribute('data-mode','scope');
  await advance(page,500);
  const cdp=await context.newCDPSession(page),box=(await fire.boundingBox())!;
  const ammo=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,34) as number);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});
  await advance(page,1600);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  expect(await ammo()).toBe(before-1);
  await expect(aim).toHaveClass(/\bon\b/);
  await fire.tap();
  await advance(page,450);
  expect(await ammo()).toBe(before-2);
  await aim.tap();
  await expect(page.locator('.touch-controls')).toHaveAttribute('data-mode','foot');
 });
});
