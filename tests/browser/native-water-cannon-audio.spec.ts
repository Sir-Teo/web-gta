import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// CAEWaterCannonAudioEntity services the section just emitted, before it advances.
test('the water cannon jet plays its native voices while it sprays',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await endStoryMission(page);
 await expect.poll(async()=>(await state()).nativeCar!=null,{timeout:30000}).toBe(true);
 await page.waitForTimeout(1000);
 await page.evaluate(()=>(window as any).__game.spawnVehicle(407));
 await expect.poll(async()=>((await state()).fleet?.cars??[]).some((c:any)=>c.modelId===407),{timeout:30000}).toBe(true);
 await page.waitForTimeout(1500);
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>((await state()).fleet?.cars??[]).some((c:any)=>c.modelId===407&&c.occupied),{timeout:20000}).toBe(true);
 await page.waitForTimeout(800);
 // Nothing plays before the gun is pressed.
 const idle=(await state()).audio.native?.waterCannon;
 expect(idle,JSON.stringify((await state()).audio.native)).toBeTruthy();
 expect(idle.playing).toBe(0);
 // Aim high. The road below the jet must not start a splash.
 await page.evaluate(()=>{(window as any).__game.render().pitch=-.18;});
 await page.waitForFunction(()=>(window as any).__game.state().waterCannon.pitch>.3);
 await page.keyboard.down('ControlLeft');
 const rising=await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),c=s.waterCannon,a=s.audio.native.waterCannon;
  if(c.sections<=8||a.playing<2)return;
  const i=c.slots.findIndex((slot:any)=>slot.id===c.id);
  const node=g.fleet().occupied.car.frameWorldPosition('misc_a'),p=a.slots[i].jetPosition;
  return {playing:a.playing,started:a.started,hit:c.slots[i].splash,
   offset:Math.hypot(p.x-node.x,p.y+node.z,p.z-node.y)};
 },undefined,{timeout:8000});
 const jet=(await rising.jsonValue())!;
 expect(jet).toMatchObject({playing:2,started:2,hit:null});
 expect(jet.offset).toBeCloseTo(1.2,2);
 // Aim down. Render publishes the contact for the next audio service.
 const spraying=await page.evaluate(async()=>{
  const g=(window as any).__game,start=g.gameTimeMs();
  g.render().pitch=.45;
  let prior;
  while(g.gameTimeMs()-start<6000){
   await new Promise(requestAnimationFrame);
   const s=g.state(),c=s.waterCannon,i=c.slots.findIndex((slot:any)=>slot.id===c.id);
   const a=s.audio.native.waterCannon.slots[i],p=a.splashPosition;
   if(prior&&p&&c.pitch<0&&c.sections===31&&a.playing===4&&Math.hypot(p.x-prior.x,p.y-prior.y,p.z-prior.z)<.001)return a;
   prior=c.slots[i].splash;
  }
  throw Error('No audible splash at the rendered contact');
 });
 expect(spraying.started).toBeGreaterThanOrEqual(4);
 await page.keyboard.up('ControlLeft');
 // The first observed gap in the full ring must already be silent at the nozzle.
 const draining=await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  if(s.waterCannon.sections<31)return {sections:s.waterCannon.sections,
   jet:s.audio.native.waterCannon.slots.some((slot:any)=>slot.jetPosition)};
 },undefined,{timeout:5000});
 const release=(await draining.jsonValue())!;
 expect(release.sections).toBeGreaterThan(0);
 expect(release.jet).toBe(false);
 await expect.poll(async()=>(await state()).waterCannon.sections,{timeout:15000}).toBe(0);
 await expect.poll(async()=>(await state()).audio.native.waterCannon.playing,{timeout:8000}).toBe(0);
 expect(errors).toEqual([]);
 console.log(JSON.stringify({jet,spraying,release}));
});

test.describe('touch water cannon',()=>{
 test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
 test('the S.W.A.T. jet stays audible as a second touch aims, then stops on release',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);await stageGroveStreet(page);
  await page.evaluate(async()=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   const id=m.vehicles.create(601,{x:2480,y:-1668,z:-100},270);
   await m.vehicles.whenSettled(id);m.runtime.world.warpPedIntoCar(1,id);
   g.render().pitch=-.18;
  });
  await expect(page.getByRole('button',{name:'Gas',exact:true})).toBeVisible();
  await page.waitForFunction(()=>{
   const c=(window as any).__game.state().waterCannon;
   return Math.abs(c.yaw)<.08&&c.pitch>.4;
  });
  const box=(await page.getByRole('button',{name:'Fire',exact:true}).boundingBox())!;
  const cdp=await page.context().newCDPSession(page),fire={x:box.x+box.width/2,y:box.y+box.height/2,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[fire]});
  try{
   await page.waitForFunction(()=>(window as any).__game.state().waterCannon.sections>8);
   const start=await page.evaluate(()=>(window as any).__game.state().audio.native.waterCannon);
   expect(start).toMatchObject({playing:2,splash:false});
   for(let i=0;i<=9;i++)await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',
    touchPoints:[fire,{id:2,x:510-i*12,y:105+i*11}]});
   await page.waitForFunction(()=>{
    const s=(window as any).__game.state();
    return s.waterCannon.yaw>.3&&s.waterCannon.pitch<.35&&s.waterCannon.drawn>0&&
     s.audio.native.waterCannon.slots.some((slot:any)=>slot.jetPosition);
   },undefined,{timeout:5000});
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  await page.waitForFunction(()=>{
   const s=(window as any).__game.state();
   return s.waterCannon.sections>0&&s.audio.native.waterCannon.playing===0;
  },undefined,{timeout:5000});
 });
});
