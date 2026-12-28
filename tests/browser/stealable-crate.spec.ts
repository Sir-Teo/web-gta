import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const state=(page:Page)=>page.evaluate(()=>(window as any).__game.state());
const crate=(page:Page,handle:number)=>page.evaluate(h=>{const g=(window as any).__game,o=g.missionForProfiling().runtime.game.objects.at(h);
 const lighting=g.scriptObjectViews()?.views.get(h)?.ambient,p=g.render().lighting.nativeWorldAmbient;
 return {held:!!o.heldBy,position:{...o.position},up:o.matrix?.up.z??1,contact:o.contactSurfaceBrightness,direct:lighting?.directMultiplier.value,worldAmbient:p};
},handle);
const setClock=(page:Page,hour:number)=>page.evaluate(hour=>{
 const g=(window as any).__game;g.sim.timeMinutes=hour*60;g.missionForProfiling().runtime.game.clock.setGameClock(hour,0,0,g.gameTimeMs());
},hour);

// SET_OBJECT_AS_STEALABLE (GUNS1's crates): on foot the enter/exit button lifts a stealable object in front of CJ and
// he carries it (IS_CHAR_HOLDING_OBJECT); the button again sets it down before him (AUTHORED: FindObjectToSteal is
// unreversed). The clips are CTaskSimpleHoldEntity's: LIFTUP for a crate on the ground, CRRY_PRTIAL over his walk while
// he carries it, PUTDWN, with the crate leaving his hands at m_fPutDownHeightZ.
test('CJ picks up a stealable crate with the enter/exit button and sets it down again',async({page})=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:60000}).toBe(true);
 await setClock(page,12);
 // The ped catalog the clips come from is in.
 await expect.poll(async()=>page.evaluate(async()=>!!(await (window as any).__game.pedestrians().scriptAnimation('PED','IDLE_stance'))),{timeout:60000,intervals:[500]}).toBe(true);
 // GUNS1's DB_AMMO a unit in front of CJ, on the ground, stealable.
 const handle=await page.evaluate(()=>{const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position,h=g.sim.player.heading;
  const x=p.x+Math.sin(h)*1.1,z=p.z+Math.cos(h)*1.1,ground=g.groundAt(x,z,p.y+2)??p.y;
  const o=m.runtime.game.objects.create('DB_AMMO',{x,y:-z,z:ground},{missionCleanup:false});m.adapterRef.setObjectAsStealable(o.handle,true);return o.handle;});
 // Drawn: its model and collision are in.
 await expect.poll(()=>page.evaluate(h=>!!(window as any).__game.scriptObjectViews()?.groupFor(h),handle),{timeout:60000}).toBe(true);
 await expect.poll(async()=>(await crate(page,handle)).contact).toBe(0.2666666805744171);
 const before=await crate(page,handle);expect(before.held).toBe(false);
 await page.locator('canvas.world').click({position:{x:400,y:300}});
 await page.keyboard.press('KeyF');
 // Before the hands arrive the object stays on the floor. Stop the actual lift
 // below its 0.6 s attachment point and advance it independently of game time.
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter.reactionName==='liftup');
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedAnimPlayingFlag(1,'LIFTUP',false);w.setPedAnimProgress(1,'LIFTUP',.1);
 });
 await page.waitForTimeout(750);
 expect(await crate(page,handle)).toMatchObject({held:false,position:before.position});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedAnimProgress(1,'LIFTUP',.5));
 await expect.poll(async()=>(await crate(page,handle)).held,{timeout:10000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedAnimPlayingFlag(1,'LIFTUP',true));
 const view=()=>page.evaluate(()=>{const v=(window as any).__game.render().nativeCharacter;return {reaction:v?.reactionName??null,carry:v?.carryPoseName??null};});
 await expect.poll(async()=>(await view()).reaction,{timeout:10000}).toBe('liftup');
 await expect.poll(async()=>(await view()).carry,{timeout:10000}).toBe('crry_prtial');
 // Carried before his chest, above where it lay.
 await page.waitForTimeout(800);
 const carried=await crate(page,handle);expect(carried.position.z).toBeGreaterThan(before.position.z+.5);
 expect(carried.contact).toBe(before.contact);
 await setClock(page,23);
 await expect.poll(async()=>(await crate(page,handle)).contact).toBe(0.13333334028720856);
 const night=await crate(page,handle),[red,green,blue]=night.worldAmbient;
 expect(night.direct).toBeCloseTo(((red+green+blue)/3+night.contact)*.95+.05,6);
 expect((await state(page)).carEntry.phase??null).toBeNull();
 await page.evaluate(()=>{const g=(window as any).__game;g.render().yaw=g.sim.player.heading+Math.PI*.6;});await page.waitForTimeout(600);
 await page.screenshot({path:'artifacts/stealable-crate.png'});
 await expect.poll(async()=>(await view()).reaction,{timeout:10000}).not.toBe('liftup');
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter.reactionName==='putdwn');
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedAnimPlayingFlag(1,'PUTDWN',false);w.setPedAnimProgress(1,'PUTDWN',.1);
 });
 expect((await view()).carry).toBeNull();
 await page.waitForTimeout(750);
 expect((await crate(page,handle)).held).toBe(true);
 // Cancelling the paused task keeps the item in hand and allows a fresh drop.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(1));
 await expect.poll(async()=>(await view()).carry).toBe('crry_prtial');
 expect((await crate(page,handle)).held).toBe(true);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter.reactionName==='putdwn');
 await expect.poll(async()=>(await crate(page,handle)).held,{timeout:10000}).toBe(false);
 const down=await crate(page,handle);expect(down.position.z).toBeLessThan(carried.position.z);
 expect(down.up).toBeCloseTo(1,5);
 expect(down.contact).toBe(night.contact);
 expect(errors).toEqual([]);
});

test.describe('touch with no active tutorial',()=>{
 test.use({hasTouch:true,viewport:{width:667,height:375}});
 test('the enter button offers a nearby crate and stays available to put it down',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
  await endStoryMission(page);
  await expect.poll(async()=>(await state(page)).player.grounded,{timeout:45000}).toBe(true);
  const handle=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position,h=g.sim.player.heading;
   const x=p.x+Math.sin(h)*1.1,z=p.z+Math.cos(h)*1.1;
   const o=m.runtime.game.objects.create('DB_AMMO',{x,y:-z,z:g.groundAt(x,z,p.y+2)??p.y},{missionCleanup:false});
   m.adapterRef.setObjectAsStealable(o.handle,true);
   return o.handle;
  });
  const enter=page.getByRole('button',{name:'Enter',exact:true});
  await expect(enter).toHaveAttribute('aria-description','Pick up',{timeout:8000});
  await enter.tap();
  await expect.poll(async()=>(await crate(page,handle)).held).toBe(true);
  await expect(enter).toHaveAttribute('aria-description','Put down');
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.render().nativeCharacter.reactionName!=='liftup')).toBe(true);
  await enter.tap();
  await expect.poll(async()=>(await crate(page,handle)).held).toBe(false);
  expect((await state(page)).carEntry.phase??null).toBeNull();
 });

 test('CJ can walk quietly up the Home Invasion stairs and carry the landing crate back down',async({page},info)=>{
  test.setTimeout(120000);
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
  await endStoryMission(page);
  // Stage the house and its upper landing crate at GUNS1's coordinates.
  // After that the entire walk uses the phone stick and the free-roam pickup button.
  await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   r.game.currentArea=8;r.world.setPedAreaVisible(1,8);
   r.world.setPedCoordinates(1,2807.62,-1171.9,1024.58);
   r.game.clothes.setTextureAndModel('BALACLAVA','BALACLAVA',17);r.world.buildPlayerModel(0);
  });
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.terrainForProfiling()?.area===8&&g.sim.player.grounded&&g.state().fadeAlpha===0;
  });
  const handle=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const o=r.game.objects.create('DB_AMMO',{x:2803.68,y:-1161.31,z:1028.305},{missionCleanup:false});
   r.game.objects.setAreaVisible(o.handle,8);r.world.setObjectAsStealable(o.handle,true);
   return o.handle;
  });
  await page.waitForFunction(h=>!!(window as any).__game.scriptObjectViews()?.groupFor(h),handle);
  // The global group is emptied at the world sweep. Watch every script
  // pass instead of trying to sample a single-frame sound between redraws.
  await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),step=m.step.bind(m);
   g.crateNoise=false;
   m.step=(...args:any[])=>{
    if(m.soundEvents.some((event:any)=>event.source==='player'&&event.level>0))g.crateNoise=true;
    return step(...args);
   };
  });
  const client=await page.context().newCDPSession(page),thumb={id:1,x:110,y:281};
  const radius=Number(await page.locator('.touch-stick-zone').getAttribute('data-travel'))*.44;
  const walk=async(x:number,y:number,z:number,loaded=false)=>{
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   try{
    await expect.poll(async()=>{
     const {p,yaw,held,sound}=await page.evaluate(h=>{
      const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
      return {p:r.world.pedPosition(1),yaw:g.render().yaw,held:r.game.objects.at(h).heldBy?.ped===1,
       sound:g.crateNoise};
     },handle);
     if(sound||held!==loaded)throw Error('Unexpected noise or lost crate at '+JSON.stringify(p));
     const dx=x-p.x,dz=p.y-y,distance=Math.hypot(dx,dz);
     if(distance<.28&&Math.abs(p.z-z)<.42)return true;
     const angle=Math.atan2(dx,-dz)+yaw;
     await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
      id:thumb.id,x:thumb.x+Math.sin(angle)*radius,y:thumb.y-Math.cos(angle)*radius,
     }]});
     return false;
    },{timeout:14000,intervals:[75],message:'Walk quietly to '+[x,y,z]}).toBe(true);
   }finally{await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  await walk(2807.3,-1169.07,1025.6);
  await walk(2804.3,-1168.92,1026.4);
  await walk(2804.39,-1161.89,1029.2);
  const enter=page.getByRole('button',{name:'Enter',exact:true});
  await expect(enter).toHaveAttribute('aria-description','Pick up');
  await enter.tap();
  await expect(enter).toHaveAttribute('aria-description','Put down');
  await page.waitForFunction(()=>{
   const view=(window as any).__game.render().nativeCharacter;
   return view.carryPoseName==='crry_prtial'&&!view.reactionName;
  });
  // On the very first carry frame the drawn object must have followed
  // the new hand position, including the offset from DB_AMMO's collision box.
  const error=await page.evaluate(h=>{
   const g=(window as any).__game,m=g.missionForProfiling(),o=m.runtime.game.objects.at(h);
   const bone=m.world.scriptPedBoneMatrix('player',24).position,box=m.world.objectModelBounds(o.model);
   const p=g.scriptObjectViews().groupFor(h).position,yaw=m.world.playerPed().heading*Math.PI/180;
   const x=-.2,y=-.2-box.min.y,c=Math.cos(yaw),s=Math.sin(yaw);
   return Math.hypot(p.x-(bone.x+c*x-s*y),-p.z-(bone.y+s*x+c*y),p.y-(bone.z-box.min.z));
  },handle);
  expect(error).toBeLessThan(.005);
  await page.screenshot({path:info.outputPath('landing.png')});
  await walk(2804.38,-1168.91,1026.4,true);
  await walk(2807.25,-1168.94,1025.6,true);
  await walk(2807.7,-1171.9,1025.6,true);
  expect((await crate(page,handle)).held).toBe(true);
  expect((await state(page)).subsystemFaults).toEqual([]);
 });
});
