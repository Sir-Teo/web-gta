import {test,expect,type Page} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {endStoryMission} from './freeRoam';

const play=(page:Page)=>page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
const saveMenu=(page:Page)=>page.getByRole('dialog',{name:'Save game'});
const confirmSave=(page:Page)=>saveMenu(page).getByRole('button',{name:'Save checkpoint'}).click({timeout:15000});
async function enterHouse(page:Page){
 await page.goto('/');await play(page);await endStoryMission(page);
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.entryExits?.count===376&&s.player.grounded&&!s.terrainHold;},undefined,{timeout:60000});
 await page.evaluate(()=>{const g=(window as any).__game;g.placePlayer(2495.33,g.groundAt(2495.33,1690.75,16),1690.75);});
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.lighting.area===3&&!s.entryExits.loading&&s.player.grounded&&s.fadeAlpha===0;},undefined,{timeout:120000});
 expect(await page.evaluate(()=>(window as any).__game.state().entryExits.stack)).toEqual(['CARLS']);
 const point=await page.evaluate(async()=>{const path='/src/assets/scmSavePoints.ts',{readInitialSavePoints}=await import(path);return readInitialSavePoints(new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer())).find((p:any)=>p.slot===0);});
 expect(point).toBeDefined();return point;
}

test('a safehouse save waits for confirmation and cancellation releases the original script',async({page},testInfo)=>{
 test.setTimeout(120000);
 const point=await enterHouse(page),errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const touchDisc=()=>page.evaluate(point=>{
  const game=(window as any).__game,w=game.missionForProfiling().runtime.world,[x,y,z]=point.pickup;
  const floor=game.groundAt(x,-y,z+1);if(floor===null)throw new Error('No floor beneath the save disc.');
  game.sim.player.health=25;
  w.setPedCoordinatesNoOffset(1,x,y,floor);
 },point);
 await touchDisc();
 const menu=saveMenu(page);
 await expect(menu).toBeVisible({timeout:10000});
 await page.screenshot({path:testInfo.outputPath('checkpoint-menu.png')});
 const read=()=>page.evaluate(()=>{
  const game=(window as any).__game,m=game.missionForProfiling(),w=m.runtime.world;
  return {time:game.gameTimeMs(),health:game.sim.player.health,paused:game.state().paused,control:m.playerControl,
   menuFinished:w.hasSaveGameFinished(),saved:!!JSON.parse(localStorage.getItem('web-gta.progress.v1')??'{}').savedLocation};
 });
 const opened=await read();
 expect(opened).toMatchObject({health:25,paused:true,control:false,menuFinished:false,saved:false});
 await page.waitForTimeout(350);
 expect(await read()).toEqual(opened);
 await menu.getByRole('button',{name:'Cancel'}).click();
 await expect(menu).toBeHidden();
 await expect.poll(read,{timeout:10000}).toMatchObject({health:25,paused:false,control:true,menuFinished:true,saved:false});
 await touchDisc();
 await expect(menu).toBeVisible({timeout:10000});
 await page.keyboard.press('Escape');
 await expect(menu).toBeHidden();
 await expect.poll(read,{timeout:10000}).toMatchObject({health:25,paused:false,control:true,menuFinished:true,saved:false});
 expect(errors).toEqual([]);
});

test('the original save disc retains scripted rain and extra colours through checkpoint reload',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const point=await enterHouse(page);
 const commands=await page.evaluate(async()=>{
  const path='/src/assets/scm.ts',{decodeScmInstruction}=await import(path);
  const g=(window as any).__game,mission=g.missionForProfiling();
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  return [2279569,2336288].map(offset=>{
   const site=decodeScmInstruction(bytes,offset),code=new Uint8Array(site.end-offset+2);
   code.set(bytes.subarray(offset,site.end));code.set([0x4e,0],code.length-2);
   const slot=mission.runtime.start(0,[],{space:code});slot.thread.run(g.gameTimeMs(),100,1);
   return site.name;
  });
 });
 expect(commands).toEqual(['FORCE_WEATHER_NOW','SET_EXTRA_COLOURS']);
 await page.waitForFunction(()=>(window as any).__game.state().weather.rain>.25);
 const environment=()=>page.evaluate(()=>{
  const game=(window as any).__game,{weather,lighting}=game.state();
  return {weather,colour:lighting.extraColour,ambient:lighting.native.ambient,postFx:lighting.native.postFx,waves:game.render().lighting.water.wavyness};
 });
 const before=await environment();
 await page.evaluate(([x,y,z]:number[])=>{
  const g=(window as any).__game,floor=g.groundAt(x,-y,z+1);
  if(floor===null)throw new Error('No safehouse floor at the original disc.');
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
 },point.pickup);
 await confirmSave(page);
 await expect(page.locator('.prompt')).toContainText('Game saved.',{timeout:15000});
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation);
 expect(saved.weather).toMatchObject({old:16,new:16,forced:16,list:expect.any(Number),interpolation:expect.any(Number),rain:expect.any(Number),timeMs:expect.any(Number)});
 expect(saved.weather.rain).toBeGreaterThan(.25);
 expect(saved.extraColour).toEqual({on:true,inter:1,hour:1,weather:21});
 await page.reload();await play(page);
 await page.waitForFunction(()=>{
  const s=(window as any).__game?.state();return s?.lighting.area===3&&!s.entryExits.loading&&s.player.grounded&&!s.terrainHold&&s.fadeAlpha===0;
 },undefined,{timeout:45000});
 const restored=await environment();
 expect(restored.weather).toMatchObject({old:16,new:16,forced:16,list:saved.weather.list,wetRoads:1});
 expect(restored.weather.rain).toBeGreaterThan(.25);
 expect(restored.weather.timeMs).toBeGreaterThanOrEqual(saved.weather.timeMs);
 expect(restored.weather.timeMs-saved.weather.timeMs).toBeLessThan(1500);
 expect(restored.waves).toBe(1);
 expect(restored.colour).toEqual(saved.extraColour);
 expect(restored.ambient).toEqual(before.ambient);expect(restored.postFx).toEqual(before.postFx);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>(window as any).__game.state().paused);
 const paused=(await environment()).weather;
 await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const still=(await environment()).weather;
 expect(still.timeMs).toBe(paused.timeMs);expect(still.windDir).toEqual(paused.windDir);
 expect(errors).toEqual([]);
});

test('a safehouse save restores the mission’s permanent map visibility after MAIN startup',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const point=await enterHouse(page);
 const hiddenFactory=()=>page.evaluate(()=>{
  const game=(window as any).__game,{hidden,solidless}=game.scriptPlacementFlags();
  return hidden.filter((key:string)=>JSON.parse(key)[1]==='sfse.ipl').map((key:string)=>{
   return {row:JSON.parse(key)[3],solidless:solidless.includes(key)};
  }).sort((a:any,b:any)=>a.row-b.row);
 });
 const initial=[{row:287,solidless:true},{row:469,solidless:true}];
 const switched=[{row:219,solidless:true},{row:458,solidless:true}];
 expect(await hiddenFactory()).toEqual(initial);
 const run=async(offsets:number[])=>page.evaluate(async offsets=>{
  const path='/src/assets/scm.ts',{decodeScmInstruction}=await import(path);
  const game=(window as any).__game,mission=game.missionForProfiling();
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  for(const offset of offsets){
   const site=decodeScmInstruction(bytes,offset);
   if(site.opcode!==0x363)throw new Error(`Unexpected visibility opcode at ${offset}`);
   const code=new Uint8Array(site.end-offset+2);
   code.set(bytes.subarray(offset,site.end));code.set([0x4e,0],code.length-2);
   const slot=mission.runtime.start(0,[],{space:code,mission:true});
   slot.thread.usesMissionCleanup=false;slot.thread.run(game.gameTimeMs(),100,1);
  }
 },offsets);
 await run([1652959,1652985,1653011,1653037]);
 expect(await hiddenFactory()).toEqual(switched);
 await page.evaluate(([x,y,z]:number[])=>{
  const game=(window as any).__game,floor=game.groundAt(x,-y,z+1);
  if(floor===null)throw new Error('No safehouse floor at the save disc.');
  game.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
 },point.pickup);
 await confirmSave(page);
 await expect(page.locator('.prompt')).toContainText('Game saved.',{timeout:15000});
 await run([1642024,1642050,1642076,1642102]);
 expect(await hiddenFactory()).toEqual(initial);

 await page.reload();await play(page);
 await page.waitForFunction(()=>{const state=(window as any).__game?.state();
  return state?.lighting.area===3&&state.player.grounded&&!state.paused&&!state.terrainHold&&state.fadeAlpha===0;
 },undefined,{timeout:90000});
 expect(await hiddenFactory()).toEqual(switched);
 await page.evaluate(()=>{
  const mission=(window as any).__game.missionForProfiling();
  mission.runtime.game.currentArea=0;
  mission.adapterRef.setPedAreaVisible(1,0);
  mission.adapterRef.setPedCoordinates(1,-2167,-236.5,40);
 });
 await page.waitForFunction(()=>(window as any).__game.terrainForProfiling()?.parts.some((part:any)=>part.name.toLowerCase()==='cf_ext_dem_sfs'),undefined,{timeout:60000});
 const collision=await page.evaluate(()=>{
  const game=(window as any).__game,scene=game.terrainForProfiling();
  return ['crackfact_sfs','cf_ext_dem_sfs'].map(name=>[...scene.sources].filter(([,source]:any)=>source.modelName.toLowerCase()===name)
   .map(([handle]:any)=>game.sim.world.getCollider(handle).isEnabled()));
 });
 expect(collision[0].length).toBeGreaterThan(0);expect(collision[1].length).toBeGreaterThan(0);
 expect(collision[0].every((enabled:boolean)=>!enabled)).toBe(true);
 expect(collision[1].every((enabled:boolean)=>enabled)).toBe(true);
 expect(errors).toEqual([]);
});

test('walking into the original house save disc applies save effects and reloads through its interior entry stack',async({page})=>{
 test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const rows:any[]=[];
 const point=await enterHouse(page);rows.push({mode:'original disc',point});
 rows.push({mode:'approach',...await page.evaluate(async point=>{
  const path='/src/simulation/WorldPickups.ts',{WorldPickups}=await import(path);
  const g=(window as any).__game,{game,world:w}=g.missionForProfiling().runtime,x=point.respawn[0],y=point.respawn[1],floor=g.groundAt(x,-y,point.pickup[2]+1);
  if(floor===null)throw new Error('No original house floor beside the save disc.');
  w.setPedCoordinatesNoOffset(1,x,y,floor);w.setCharHeading(1,180);g.render().yaw=g.sim.player.heading+Math.PI;
  const t=(window as any).__safehouseSave={original:g.sim.passTime,passes:[] as any[],collect:WorldPickups.prototype.collect,collects:[] as any[]};
  WorldPickups.prototype.collect=function(this:any,state:any){if(state.pickup.category==='save')t.collects.push({id:state.pickup.id,position:{...g.sim.player.position},grounded:g.sim.player.grounded});return t.collect.call(this,state);};
  g.sim.passTime=function(this:any,minutes:number){const before=this.timeMinutes,result=t.original.call(this,minutes);t.passes.push({minutes,before,after:this.timeMinutes});return result;};
  g.sim.player.health=25;g.sim.player.stamina=-50;game.stats.set(181,1);w.addArmourToPed(1,37);
  game.stats.set(121,6);game.stats.set(176,2);game.stats.set(177,4);game.stats.pedsKilledOfThisType[20]=2;
  return {floor,position:{...g.sim.player.position},heading:g.sim.player.heading};
 },point)});
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 try{
  await page.keyboard.down('KeyW');
  await page.waitForFunction(()=>(window as any).__safehouseSave.collects.length>0,undefined,{timeout:30000});await page.keyboard.up('KeyW');
  await confirmSave(page);
  await page.waitForFunction(()=>(window as any).__safehouseSave.passes.length>0,undefined,{timeout:15000});
  await page.waitForFunction(()=>{const g=(window as any).__game,s=g.state(),saved=JSON.parse(localStorage.getItem('web-gta.progress.v1')??'null');return g.missionForProfiling().playerControl&&s.player.grounded&&s.fadeAlpha===0&&saved?.savedLocation?.area===3;},undefined,{timeout:15000});
  const saved=await page.evaluate(()=>{const g=(window as any).__game,s=g.state();return {passes:(window as any).__safehouseSave.passes,save:JSON.parse(localStorage.getItem('web-gta.progress.v1')??'null'),position:{...g.sim.player.position},health:g.sim.player.health,stamina:g.sim.player.stamina,capacity:g.sim.playerSprintCapacity(),grounded:g.sim.player.grounded,stack:s.entryExits.stack,area:s.lighting.area};});
  rows.push({mode:'saved',...saved});expect(saved.passes).toHaveLength(1);expect(saved.passes[0].minutes).toBe(360);expect((saved.passes[0].after-saved.passes[0].before+1440)%1440).toBeCloseTo(360,6);
  expect(saved.health).toBe(100);expect(saved.stamina).toBe(saved.capacity);expect(saved.area).toBe(3);expect(saved.stack).toEqual(['CARLS']);expect(saved.grounded).toBe(true);
  const location=saved.save.savedLocation;expect([location.x,location.y,location.z]).toEqual(point.respawn);expect(location.area).toBe(3);expect(location.enexStack).toHaveLength(1);
  expect(saved.save.cityUnlocked).toBe(1);
  expect(Math.hypot(saved.position.x-point.respawn[0],saved.position.z+point.respawn[1])).toBeLessThan(.75);
  await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0');await page.screenshot({path:'artifacts/safehouse-save-flow.png'});
 }finally{await page.keyboard.up('KeyW');rows.push({mode:'observed',...await page.evaluate(async()=>{const g=(window as any).__game,t=(window as any).__safehouseSave,path='/src/simulation/WorldPickups.ts',{WorldPickups}=await import(path);if(!t)return {};g.sim.passTime=t.original;WorldPickups.prototype.collect=t.collect;return {collects:t.collects,passes:t.passes};})});writeFileSync('artifacts/safehouse-save-flow.json',JSON.stringify({rows,errors},null,2));}
 await page.evaluate(()=>{
  (window as any).__game.sim.player.armour=12;
  window.dispatchEvent(new Event('pagehide'));
 });
 await page.reload();await play(page);
 await page.waitForFunction(()=>{const g=(window as any).__game,s=g.state();return s.lighting.area===3&&!s.entryExits.loading&&g.sim.player.grounded&&g.missionForProfiling()?.runtime.game.stats.get(181)===1;},undefined,{timeout:120000});
 const restored=await page.evaluate(()=>{
  const g=(window as any).__game,s=g.state(),stats=g.missionForProfiling().runtime.game.stats;
  return {position:{...g.sim.player.position},stack:s.entryExits.stack,minutes:g.sim.timeMinutes,area:s.lighting.area,
   armour:g.sim.player.armour,cityUnlocked:stats.get(181),kills:stats.get(121),pendingKills:stats.get(176),careerKills:stats.get(177),criminal:stats.pedsKilledOfThisType[20]};
 });
 rows.push({mode:'restored',...restored});expect(restored.stack).toEqual(['CARLS']);expect(Math.hypot(restored.position.x-point.respawn[0],restored.position.z+point.respawn[1])).toBeLessThan(1);
 expect(restored.armour).toBe(37);
 expect(restored).toMatchObject({kills:6,pendingKills:0,careerKills:6,criminal:2});
 writeFileSync('artifacts/safehouse-save-flow.json',JSON.stringify({rows,errors},null,2));expect(errors).toEqual([]);
});

test('DESERT4 opens the Verdant Meadows offer and ownership survives through the underground save',async({page})=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const key='web-gta.progress.v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,cityUnlocked:3,money:180000,
   savedLocation:{x:429,y:2535.52,z:15.54,heading:0,timeMinutes:720}}));
 });
 const atAirstrip=()=>page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state(),mission=g?.missionForProfiling();
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&s.entryExits?.count===376&&
   mission?.runtime.active.length&&!mission.playerOnAMission()&&Math.abs(s.player.position.x-429)<2;
 },undefined,{timeout:90000});
 await page.goto('/?area=verdant-meadows');await play(page);await atAirstrip();
 const purchaseState=()=>page.evaluate(async()=>{
  const path='/src/world/nativeEntryExits.ts',{ENEX}=await import(path);
  const g=(window as any).__game,mission=g.missionForProfiling();
  const entrance=g.entryExits().pool.find((e:any)=>e.name==='DESHOUS'&&e.area===10);
  const pickups=g.state().pickups.scripted;
  const sale=mission.runtime.game.pickups.all.some((p:any)=>p.position.x===426.375&&p.position.y===2530.625&&
   pickups.some((visible:any)=>visible.id===`script:${p.handle}`));
  return {cash:g.sim.money,locked:(entrance.flags&ENEX.ENABLE_ACCESS)===0,spent:mission.runtime.game.stats.get(15),sale,
   school:mission.runtime.active.filter(({thread}:any)=>thread.name==='PSCH').length};
 });
 const offerBlips=()=>page.evaluate(()=>{
  const game=(window as any).__game.missionForProfiling().runtime.game;
  return game.radar.traces.filter((trace:any)=>trace.tracking&&Math.hypot(trace.position.x-426.4972,trace.position.y-2530.689)<.5)
   .map(({sprite,shortRange,display}:any)=>({sprite,shortRange,display}));
 });
 expect(await purchaseState()).toEqual({cash:180000,locked:true,spent:0,sale:true,school:0});
 expect(await offerBlips()).toEqual([{sprite:32,shortRange:true,display:2}]);

 const stageAddress=await page.evaluate(async()=>{
  const path='/src/assets/scm.ts',accessPath='/src/assets/scmPropertyAccess.ts';
  const {readScmHeader,decodeScmInstruction}=await import(path),{readPropertyAccess}=await import(accessPath);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {missions}=readScmHeader(bytes);
  const story=missions.find((m:any)=>decodeScmInstruction(bytes,m.start,m.end).parameters[0]?.value==='DESERT4');
  const stage=readPropertyAccess(bytes).find((property:any)=>property.offer?.name==='BUY3')?.offer?.progressGlobal;
  if(!story||stage===undefined)throw new Error('The airstrip offer and its mission counter are missing.');
  const runtime=(window as any).__game.missionForProfiling().runtime,space=runtime.scriptSpace;
  // Stage the three preceding missions, then run the mission that increments the counter and creates the offer.
  new DataView(space.buffer,space.byteOffset,space.byteLength).setInt32(stage,3,true);
  runtime.loadAndLaunchMission(story.index);
  return stage as number;
 });
 const storyStage=()=>page.evaluate(address=>{
  const space=(window as any).__game.missionForProfiling().runtime.scriptSpace;
  return new DataView(space.buffer,space.byteOffset,space.byteLength).getInt32(address,true);
 },stageAddress);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),{runtime}=mission;
  if(runtime.game.cutscene.running)g.skipCutscene();
  return runtime.game.missionPassedKey==='DESERT4'&&!mission.playerOnAMission()&&g.state().player.grounded&&
   runtime.active.some(({thread}:any)=>thread.name==='BUY3');
 },undefined,{timeout:60000});
 const arrival=await page.evaluate(()=>(window as any).__game.state().player.position);
 expect(Math.hypot(arrival.x+696.0359,arrival.z+948.1198)).toBeLessThan(1);
 expect(await storyStage()).toBe(4);
 expect(await offerBlips()).toEqual([{sprite:31,shortRange:true,display:2}]);

 await page.reload();await play(page);await atAirstrip();
 await expect.poll(offerBlips,{timeout:8000}).toEqual([{sprite:31,shortRange:true,display:2}]);
 expect(await storyStage()).toBe(4);

 // This fixture asks the original script for a second offer after the purchase.
 const startOffer=()=>page.evaluate(async()=>{
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(path);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {entry,mainSize}=readScmHeader(bytes);
  const buyer=decodeScmInstructions(bytes,entry,mainSize).find((op:any)=>op.name==='SCRIPT_NAME'&&op.parameters[0]?.value==='BUY3');
  if(!buyer)throw new Error('The Verdant Meadows purchase script is missing.');
  (window as any).__game.missionForProfiling().runtime.start(buyer.offset);
 });
 const sale=await page.waitForFunction(()=>{
  const g=(window as any).__game,mission=g.missionForProfiling();
  const pickup=mission.runtime.game.pickups.all.find((p:any)=>p.price===80000&&p.position.x===426.375&&p.position.y===2530.625);
  return pickup&&g.state().pickups.scripted.some((s:any)=>s.id===`script:${pickup.handle}`&&s.drawn)&&pickup.position;
 });
 const salePosition=await sale.jsonValue() as {x:number;y:number;z:number};
 const standAtSale=()=>page.evaluate(({x,y,z})=>{
  const g=(window as any).__game,floor=g.groundAt(x,-y,z+.25);
  if(floor===null)throw new Error('The property pickup has no supporting ground.');
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
 },salePosition);
 await standAtSale();
 const owned={cash:100000,locked:false,spent:80000,sale:false,school:1};
 await expect.poll(purchaseState,{timeout:15000}).toEqual(owned);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).ownedProperties)).toEqual([['3411,20245',80000]]);
 await page.reload();await play(page);await atAirstrip();
 expect(await purchaseState()).toEqual(owned);
 expect(await storyStage()).toBe(4);
 expect(await offerBlips()).toEqual([]);
 await startOffer();
 await page.waitForFunction(()=> (window as any).__game.missionForProfiling().runtime.game.pickups.all.some((p:any)=>p.price===80000&&p.position.x===426.375&&p.position.y===2530.625));
 await standAtSale();
 await page.waitForFunction(()=> (window as any).__game.state().player.grounded);
 expect(await purchaseState()).toEqual(owned);

 const door=await page.evaluate(async()=>{
  const path='/src/world/nativeEntryExits.ts',{ENEX,entryExitPosition}=await import(path);
  const g=(window as any).__game,entry=g.entryExits().pool.find((e:any)=>e.name==='DESHOUS'&&e.area===10);
  if(!entry)throw new Error('The Verdant Meadows entrance is missing.');
  const [x,y]=entryExitPosition(entry),floor=g.groundAt(x,-y,25),locked=(entry.flags&ENEX.ENABLE_ACCESS)===0;
  if(floor===null)throw new Error('The Verdant Meadows entrance has no ground.');
  g.placePlayer(x,floor,-y);
  return {x,y,locked};
 });
 expect(door.locked).toBe(false);
 expect(door.x).toBeCloseTo(423.985,3);expect(door.y).toBeCloseTo(2536.49,3);

 const inSafehouse=()=>page.waitForFunction(()=>{
  const s=(window as any).__game?.state();
  return s?.lighting.area===10&&s.entryExits?.stack.join()==='DESHOUS'&&!s.entryExits.loading&&s.player.grounded&&s.fadeAlpha===0;
 },undefined,{timeout:120000});
 await inSafehouse();
 const {point,floor}=await page.evaluate(async()=>{
  const path='/src/assets/scmSavePoints.ts',{readInitialSavePoints}=await import(path);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const point=readInitialSavePoints(bytes).find((p:any)=>p.slot===2);
  if(!point)throw new Error('The Verdant Meadows save coordinates are missing.');
  const g=(window as any).__game,[x,y,z]=point.pickup,floor=g.groundAt(x,-y,z+1);
  if(floor===null)throw new Error('No floor beneath the Verdant Meadows save disc.');
  g.sim.player.health=25;
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
  return {point,floor};
 });
 expect(floor).toBeCloseTo(9,3);
 await confirmSave(page);
 await expect(page.locator('.prompt')).toContainText('Game saved.',{timeout:15000});
 await inSafehouse();
 const saved=await page.evaluate(()=>({health:(window as any).__game.sim.player.health,
  location:JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation}));
 expect(saved.health).toBe(100);
 expect(saved.location).toMatchObject({area:10,enexStack:[expect.any(Number)]});
 expect([saved.location.x,saved.location.y,saved.location.z]).toEqual(point.respawn);

 await page.reload();await play(page);await inSafehouse();
 const position=await page.evaluate(()=>(window as any).__game.state().player.position);
 expect(Math.hypot(position.x-point.respawn[0],position.z+point.respawn[1])).toBeLessThan(.35);
 expect(position.y).toBeCloseTo(9,1);
 const [exitX,exitY]=await page.evaluate(async()=>{
  const path='/src/world/nativeEntryExits.ts',{entryExitPosition}=await import(path);
  const g=(window as any).__game,exit=g.entryExits().pool.find((e:any)=>e.name==='DESHOUS'&&e.area===0);
  if(!exit)throw new Error('The Verdant Meadows exit is missing.');
  const [x,y,z]=entryExitPosition(exit),floor=g.groundAt(x,-y,z+1);
  if(floor===null)throw new Error('No floor at the Verdant Meadows exit.');
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
  return exit.exit;
 });
 expect(exitX).toBeCloseTo(429.157,3);expect(exitY).toBeCloseTo(2535.52,3);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.lighting.area===0&&s.entryExits.stack.length===0&&!s.entryExits.loading&&s.player.grounded&&s.fadeAlpha===0;
 },undefined,{timeout:120000});
 const outside=await page.evaluate(()=>(window as any).__game.state().player.position);
 expect(Math.hypot(outside.x-exitX,outside.z+exitY)).toBeLessThan(1);
 expect(outside.y).toBeGreaterThan(14);
 await page.evaluate(()=>{
  const g=(window as any).__game,x=415.55,y=2533.57,floor=g.groundAt(x,-y,20.18);
  if(floor===null)throw new Error('The flying-school entrance has no supporting ground.');
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
 });
 await page.waitForFunction(()=> (window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.base>0&&thread.name==='DESERT5'),undefined,{timeout:12000});
 expect(errors).toEqual([]);
});

test('an active scripted primary task blocks the original save disc without healing or advancing six hours',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const point=await enterHouse(page);
 const before=await page.evaluate(point=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,x=point.pickup[0],y=point.pickup[1],floor=g.groundAt(x,-y,point.pickup[2]);
  if(floor===null)throw new Error('No original floor at the save disc.');w.setPedCoordinatesNoOffset(1,x,y,floor);
  w.givePedScriptedTask(1,{kind:'standStill',time:60000},0x05ba);g.sim.player.health=25;
  const t=(window as any).__taskSave={original:g.sim.passTime,passes:[] as number[]};g.sim.passTime=function(this:any,minutes:number){t.passes.push(minutes);return t.original.call(this,minutes);};
  return {minute:g.sim.timeMinutes,position:{...g.sim.player.position},task:w.scriptTaskStatus(1,0x05ba)};
 },point);
 try{
  await page.waitForFunction(minute=>{const g=(window as any).__game;return (window as any).__taskSave.passes.length>0||(g.sim.timeMinutes-minute+1440)%1440>=2;},before.minute,{timeout:30000});
  const after=await page.evaluate(()=>{const g=(window as any).__game;return {minute:g.sim.timeMinutes,health:g.sim.player.health,passes:(window as any).__taskSave.passes,task:g.missionForProfiling().runtime.world.scriptTaskStatus(1,0x05ba),savedLocation:JSON.parse(localStorage.getItem('web-gta.progress.v1')??'null')?.savedLocation??null};});
  writeFileSync('artifacts/safehouse-save-task.json',JSON.stringify({point,before,after,errors},null,2));expect(after.passes).toEqual([]);expect(after.health).toBe(25);expect(after.task).toBe(1);expect(after.savedLocation).toBeNull();expect(errors).toEqual([]);
 }finally{await page.evaluate(()=>{const g=(window as any).__game;g.sim.passTime=(window as any).__taskSave.original;g.missionForProfiling().runtime.world.clearPedTasks(1);});}
});

test('a rejected checkpoint preserves the player state and can be retried from the save menu',async({page})=>{
 test.setTimeout(120000);
 const point=await enterHouse(page);
 await page.evaluate(([x,y,z])=>{
  const g=(window as any).__game,original=Storage.prototype.setItem;
  const trial=(window as any).__saveTrial={blocked:true,attempts:0,passTime:g.sim.passTime,minutes:[] as number[]};
  Storage.prototype.setItem=function(key,value){
   if(key==='web-gta.progress.v1'&&JSON.parse(value).savedLocation){trial.attempts++;if(trial.blocked)throw new DOMException('Storage is full','QuotaExceededError');}
   return original.call(this,key,value);
  };
  g.sim.passTime=function(this:any,minutes:number){trial.minutes.push(minutes);return trial.passTime.call(this,minutes);};
  g.sim.player.health=25;
  const stats=g.missionForProfiling().runtime.game.stats;stats.set(176,2);stats.set(177,4);
  const floor=g.groundAt(x,-y,z+1);
  if(floor===null)throw new Error('No safehouse floor at the save disc.');
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
 },point.pickup);
 await confirmSave(page);
 await expect(saveMenu(page).getByRole('alert')).toHaveText('The game could not be saved.');
 const failed=await page.evaluate(()=>{
  const g=(window as any).__game,t=(window as any).__saveTrial;
  const stats=g.missionForProfiling().runtime.game.stats;
  return {health:g.sim.player.health,position:g.sim.player.position,minutes:t.minutes,paused:g.state().paused,checkpoint:JSON.parse(localStorage.getItem('web-gta.progress.v1')??'{}').savedLocation,
   pendingKills:stats.get(176),careerKills:stats.get(177)};
 });
 expect(failed.health).toBe(25);
 expect(failed.minutes).toEqual([]);
 expect(failed.paused).toBe(true);
 expect(failed.checkpoint).toBeUndefined();
 expect(failed).toMatchObject({pendingKills:2,careerKills:4});
 expect(Math.hypot(failed.position.x-point.pickup[0],failed.position.z+point.pickup[1])).toBeLessThan(.5);
 expect(await page.evaluate(()=>(window as any).__saveTrial.attempts)).toBe(1);
 await page.evaluate(()=>{(window as any).__saveTrial.blocked=false;});
 await confirmSave(page);
 await expect(saveMenu(page)).toBeHidden();
 await expect(page.locator('.prompt')).toContainText('Game saved.',{timeout:10000});
 const saved=await page.evaluate(()=>{const g=(window as any).__game,t=(window as any).__saveTrial,stats=g.missionForProfiling().runtime.game.stats;
  return {health:g.sim.player.health,attempts:t.attempts,minutes:t.minutes,checkpoint:JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation,
   pendingKills:stats.get(176),careerKills:stats.get(177)};});
 expect(saved).toMatchObject({health:100,attempts:2,minutes:[360],checkpoint:{area:3,enexStack:[expect.any(Number)]},pendingKills:0,careerKills:6});
});
