import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {inspectOutfit} from './inspectOutfit';
import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {endStoryMission,prepareGymVisitor} from './freeRoam';

/** The shops run from script.img's streamed scripts inside interiors, so they need MODELS\GTA_INT.IMG published. */
const interiorsPublished=(JSON.parse(readFileSync('public/play/world/manifest.json','utf8')).archives??[]).some((a:{name:string})=>a.name==='gta_int.img');
const state=(page:Page)=>page.evaluate(()=>(window as any).__game.state());
const shop=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g.missionForProfiling(),game=m.runtime.game;
 return {threads:m.runtime.active.map((a:any)=>a.thread.name as string),gaveUp:m.snapshot().gaveUp,money:g.sim.money as number,health:g.sim.player.health as number,
  weapon:g.state().weapons?.id as number,menu:game.menus.inUse.some((used:boolean)=>used),miniGame:game.miniGameInProgress as boolean};
});
/** Free roam with money, CJ walked through the named door and standing inside. */
async function inside(page:Page,door:string,beforeEntry?:()=>Promise<void>){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await expect.poll(async()=>(await state(page)).entryExits?.count,{timeout:90000}).toBe(376);
 await endStoryMission(page);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:60000}).toBe(true);
 await page.evaluate(()=>{(window as any).__game.sim.money=5000;});
 if(door==='PAPER')await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(city,3);g.sim.timeMinutes=720;r.world.switchEntryExit('PAPER',true);
 },STAT_CITY_UNLOCKED);
 if(door==='GYM1')await prepareGymVisitor(page);
 await beforeEntry?.();
 // Let the normal script placement resolve the step or wall at the door.
 await page.evaluate(name=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name===name&&p.area===0);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
 },door);
 await expect.poll(async()=>(await state(page)).lighting.area,{timeout:120000}).not.toBe(0);
 await expect.poll(async()=>(await state(page)).entryExits.loading,{timeout:60000}).toBe(false);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:30000}).toBe(true);
}
/** Stand CJ on a native point of the interior, on its floor. */
const standAt=(page:Page,x:number,y:number)=>page.evaluate(([x,y])=>{const g=(window as any).__game,p=g.state().player.position;g.placePlayer(x,g.groundAt(x,-y,p.y+1.5)??p.y,-y);},[x,y]);
const tap=async(page:Page,key:string)=>{await page.keyboard.down(key);await page.waitForTimeout(150);await page.keyboard.up(key);};

// ammu.scm (INTMAN starts it in an Ammu-Nation): the clerk behind the counter, the menus at the marker, BUY_ITEM.
test('CJ buys a pistol over the Ammu-Nation counter',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'AMMUN1');
 await expect.poll(async()=>(await shop(page)).threads,{timeout:30000}).toContain('AMUNAT');
 // The counter's marker: (296.506, -38.168), where the script's LOCATE_STOPPED_CHAR_ON_FOOT_3D waits.
 await standAt(page,296.5,-38.17);
 await expect.poll(async()=>(await shop(page)).menu,{timeout:30000}).toBe(true);
 expect((await shop(page)).miniGame).toBe(true);
 // CMenuSystem's highlight sound: a move down the menu plays FRONTEND_MENU's pair (slot 1), and a move back up.
 // Counted as they start: the pair lasts about 160 ms, which a look at the playing sounds can miss.
 await page.evaluate(async()=>{
  const path='/src/audio/native/NativeSoundManager.ts',{NativeSoundManager}=await import(path),proto=NativeSoundManager.prototype,play=proto.playSound;
  (window as any).__menuSounds=0;
  proto.playSound=function(p:any){const sound=play.call(this,p);if(sound&&p.slot===1)(window as any).__menuSounds++;return sound;};
 });
 const menuSounds=()=>page.evaluate(()=>(window as any).__menuSounds);
 await tap(page,'KeyS');
 await expect.poll(menuSounds,{timeout:3000}).toBeGreaterThan(0);
 await page.waitForTimeout(600);await tap(page,'KeyW');await page.waitForTimeout(600);
 // Sprint is the script's cross button: Pistols, then the 9mm, then buy it.
 for(let presses=0;presses<6&&(await shop(page)).money===5000;presses++){await tap(page,'ShiftLeft');await page.waitForTimeout(1500);}
 const bought=await shop(page);
 expect(bought.money).toBe(4800);expect(bought.weapon).toBe(22);
 // ammu.scm's REPORT_MISSION_AUDIO_EVENT 1052 (SOUND_AMMUNATION_BUY_WEAPON): AE_FRONTEND_PURCHASE_WEAPON's pair.
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().audio.native?.script.handled[1052]??0),{timeout:5000}).toBeGreaterThan(0);
 await page.screenshot({path:'artifacts/interior-shops-ammu.png'});
 // The enter-car key is its triangle: back out of the menus, and the script hands control back.
 for(let presses=0;presses<4&&(await shop(page)).miniGame;presses++){await tap(page,'KeyF');await page.waitForTimeout(1500);}
 const left=await shop(page);expect(left.miniGame).toBe(false);expect(left.gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

// CEntryExit::TransitionFinished sets CGame::currArea to the spawn point's area, which GET_AREA_VISIBLE reads: through
// Ammu-Nation's door the script hears the interior's area, and back out it hears the street's.
test('walking through a door changes the area the script sees',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'AMMUN1');
 const area=(await state(page)).lighting.area;
 expect(area).not.toBe(0);
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.currentArea)).toBe(area);
 expect(errors).toEqual([]);
});

// CTheScripts::HighlightImportantArea: the counter's LOCATE_STOPPED_CHAR_ON_FOOT_3D asks for its area to be highlighted,
// and CShadows::RenderIndicatorShadow puts three red cylinders there (0.8, 0.9 and the full half width of 1).
test('the Ammu-Nation counter shows the red marker its locate highlights',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'AMMUN1');
 await expect.poll(async()=>(await shop(page)).threads,{timeout:30000}).toContain('AMUNAT');
 await standAt(page,294.5,-36.5);
 const near=async()=>((await state(page)).markers3d.list as {type:number;position:number[];size:number;colour:number[]}[])
  .filter(m=>m.type===1&&Math.hypot(m.position[0]-296.5,m.position[1]+38.17)<.5);
 await expect.poll(async()=>(await near()).length,{timeout:30000}).toBe(3);
 const cylinders=await near();
 expect(cylinders.map(m=>m.size).sort()).toEqual([.8,.9,1]);
 // Red, at a third of PlaceMarkerSet's 255 before the distance fade.
 for(const m of cylinders){expect(m.colour.slice(0,3)).toEqual([255,0,0]);expect(m.colour[3]).toBeLessThanOrEqual(85);}
 await page.screenshot({path:'artifacts/interior-shops-marker.png'});
 expect(errors).toEqual([]);
});

// junkfud.scm and foodbrains.scm in a Cluckin' Bell: the clerk at his scripted attractor, the meal menu, BUY_ITEM.
test('CJ buys a meal at Cluckin\' Bell',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'FDCHICK');
 await expect.poll(async()=>(await shop(page)).threads,{timeout:30000}).toContain('JFUD');
 // 2.5 units in front of the clerk the script makes at (368.789, -4.357), heading 180.
 await standAt(page,368.79,-6.86);
 await expect.poll(async()=>(await shop(page)).menu,{timeout:40000}).toBe(true);
 for(let presses=0;presses<4&&(await shop(page)).money===5000;presses++){await tap(page,'ShiftLeft');await page.waitForTimeout(2500);}
 expect((await shop(page)).money).toBeLessThan(5000);
 await page.screenshot({path:'artifacts/interior-shops-food.png'});
 expect((await shop(page)).gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

test('pizza at the counter raises earned health capacity and the HUD keeps it after reload',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const warnings:string[]=[];
 page.on('console',msg=>{if(msg.text().includes('Terrain window installed without support confirmation'))warnings.push(msg.text());});
 await inside(page,'FDPIZA');
 await expect.poll(async()=>(await shop(page)).threads,{timeout:30000}).toContain('JFUD');
 await standAt(page,374,-119.64);
 await expect.poll(async()=>(await shop(page)).menu,{timeout:40000}).toBe(true);
 // Feed the same stat as healthy meals up to exactly the threshold, without
 // bypassing the real restaurant for the purchase that tips it over.
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,{stats,playerInfo}=g.missionForProfiling().runtime.game;
  return {health:g.sim.player.health,max:playerInfo.maxHealth,stat:stats.get(24),hours:stats.player.hunger.hoursDidntEat,
   credit:stats.foodHealthCredit,fat:stats.get(21),cash:g.sim.money};
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,{stats}=g.missionForProfiling().runtime.game;
  for(let i=0;i<25;i++){g.sim.player.health=50;stats.increment(335,40);}
  g.sim.player.health=50;stats.player.hunger.hoursDidntEat=47;
 });
 expect(await read()).toMatchObject({stat:569,credit:1000,hours:47,max:125,health:50,cash:5000});
 for(let tries=0;tries<4&&(await shop(page)).money===5000;tries++){await tap(page,'ShiftLeft');await page.waitForTimeout(2200);}
 await expect.poll(read).toMatchObject({stat:589,credit:0,hours:36,max:129,health:70,cash:4998,fat:200});
 const bar=page.getByRole('progressbar',{name:'Health',exact:true});
 await tap(page,'KeyF');
 await expect.poll(async()=>(await shop(page)).menu).toBe(false);
 await expect(bar).toHaveAttribute('aria-valuemax','129');
 // Reproduce INTRO2's scripted exit from this interior before saving.
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().playerControl);
 await page.evaluate(()=>{
  const {game,world}=(window as any).__game.missionForProfiling().runtime;
  game.currentArea=0;
  world.setPedCoordinates(1,2102.21,-1806.65,12.4);
  world.setCharHeading(1,75);
  world.setPedAreaVisible(1,0);
 });
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.lighting.area===0&&!s.entryExits.loading&&s.player.grounded;
 });
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.loadSceneInDirection(2102.21,-1806.65,12.4,75));
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return !s.terrainHold&&s.following?.pending===null&&s.player.grounded;
 });
 // A grounded flag can be set while the placement is still resolving.
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return {...p,ms:g.gameTimeMs(),floor:g.groundAt(p.x,p.z,p.y+1),grounded:g.sim.player.grounded};
 });
 const arrival=await sample();
 await page.waitForFunction(ms=>(window as any).__game.gameTimeMs()>=ms+1800,arrival.ms);
 const out=await sample();
 console.log('Pizza exit',JSON.stringify({arrival,out}));
 expect(Math.hypot(out.x-2102.21,out.z-1806.65)).toBeLessThan(1);
 for(const point of [arrival,out]){
  expect(point.grounded).toBe(true);
  expect(point.y).toBeCloseTo(12.58,1);
  expect(point.y-point.floor).toBeCloseTo(.025,2);
 }
 expect(warnings).toEqual([]);
 await page.reload();
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(read).toMatchObject({stat:589,max:129,credit:0});
 await expect(bar).toHaveAttribute('aria-valuemax','129');
 expect(errors).toEqual([]);
});

// vending_machine.scm, started by the object brain MAIN allocates to CJ_SPRUNK1: a dollar for thirty health.
test('a Sprunk machine sells CJ a drink',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'X7_11S');
 const machine=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling();
  for(let i=0;i<60;i++){const found=m.brainObjectsSnapshot().find((b:any)=>b.model==='CJ_SPRUNK1');if(found)return found;await new Promise(r=>setTimeout(r,500));}
  return null;
 });
 expect(machine).not.toBeNull();
 // The script's use point: a unit in front of the machine (GET_OFFSET_FROM_OBJECT_IN_WORLD_COORDS 0 -1 0.5).
 const h=machine.heading*Math.PI/180,x=machine.position.x+Math.sin(h),y=machine.position.y-Math.cos(h);
 await standAt(page,x,y);
 await expect.poll(async()=>(await shop(page)).threads,{timeout:30000}).toContain('VENDING');
 await page.evaluate(()=>{(window as any).__game.sim.player.health=50;});
 await page.waitForTimeout(2500);
 for(let presses=0;presses<5&&(await shop(page)).money===5000;presses++){await tap(page,'KeyF');await page.waitForTimeout(1500);}
 expect((await shop(page)).money).toBe(4999);
 await expect.poll(async()=>(await shop(page)).health,{timeout:30000}).toBeGreaterThanOrEqual(80);
 expect((await shop(page)).gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

// gymbench.scm, started by the object brain on GYM_BENCH1: the weight menu, then CJ on the bench with the bar.
test('the Ganton gym bench takes CJ for a set',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'GYM1');
 await expect.poll(async()=>(await shop(page)).threads,{timeout:60000}).toContain('GYMBENC');
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,area=g.state().lighting.area;
  return g.pedestrians()?.people.filter((p:any)=>p.interiorWander&&!p.mission&&p.areaCode===area).length??0;
 }),{timeout:30000}).toBeGreaterThan(0);
 // The script's own use point (its locals 5 to 7), a unit in front of the bench.
 const at=await page.evaluate(()=>{const t=(window as any).__game.missionForProfiling().runtime.active.find((a:any)=>a.thread.name==='GYMBENC').thread;return [t.locals.getFloat32(20,true),t.locals.getFloat32(24,true)];});
 await standAt(page,at[0],at[1]);
 await page.waitForTimeout(2500);
 // GET_CURRENT_DATE lets the first session of the day through: the weights menu comes up with the controls taken.
 for(let presses=0;presses<5&&!(await shop(page)).menu;presses++){await page.keyboard.down('KeyF');await page.waitForTimeout(400);await page.keyboard.up('KeyF');await page.waitForTimeout(2500);}
 expect((await shop(page)).menu).toBe(true);
 await tap(page,'ShiftLeft');
 // The menu goes and the set begins: the rep counter is on the screen.
 await expect.poll(async()=>(await shop(page)).menu,{timeout:20000}).toBe(false);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.onscreenTimer.counters.some((c:any)=>c.enabled)),{timeout:30000}).toBe(true);
 await page.screenshot({path:'artifacts/interior-shops-gym.png'});
 // The gym's sounds: LOAD_MISSION_AUDIO of SOUND_BANK_GYM puts the whole gym bank (226) in a mission bank slot, and the
 // script's reports (1117 as the set starts) play from it.
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().audio.native?.banks.slots.some(([slot,bank]:number[])=>slot>=26&&slot<=29&&bank===226)),{timeout:30000}).toBe(true);
 const reps=()=>page.evaluate(()=>{
  const counters=(window as any).__game.missionForProfiling().runtime.game.onscreenTimer.counters;
  return Number(counters.find((c:any)=>c.enabled&&c.textKey==='GYM1_2')?.displayed??0);
 });
 {const {width,height}=page.viewportSize()!;await page.mouse.move(width/2,height/2);}
 for(let i=0;i<18&&await reps()<2;i++){
  await page.keyboard.press('ShiftLeft',{delay:90});
  await page.waitForTimeout(35);
  await page.mouse.down();await page.waitForTimeout(90);await page.mouse.up();
  await page.waitForTimeout(35);
 }
 expect(await reps()).toBeGreaterThanOrEqual(2);
 const script=await page.evaluate(()=>(window as any).__game.state().audio.native?.script);
 expect(Object.keys(script.handled).map(Number).some(e=>e>=1113&&e<=1124)).toBe(true);
 await tap(page,'KeyF');
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {control:m.playerControl,counters:m.runtime.game.onscreenTimer.counters.some((c:any)=>c.enabled),collision:g.sim.playerCollider.isEnabled()};
 }),{timeout:18000}).toEqual({control:true,counters:false,collision:true});
 expect((await shop(page)).gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

test('the gym bench enforces the restored training limit until the next game date',async({page})=>{
 test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');
 test.setTimeout(90000);
 // Supply the gym history independently of story progress. The full house
 // checkpoint round trip is exercised by safehouse-save-flow.
 await page.addInitScript(()=>{
  const date={day:1,month:1};
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,gym:{checked:date,limited:date,training:204}}));
 });
 await inside(page,'GYM1');
 await expect.poll(async()=>(await shop(page)).threads,{timeout:30000}).toContain('GYMBENC');
 const at=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const t=r.active.find((a:any)=>a.thread.name==='GYMBENC').thread;
  return {x:t.locals.getFloat32(20,true),y:t.locals.getFloat32(24,true),
   day:r.game.clock.days,month:r.game.clock.month,limited:r.globals.getInt32(21388,true)};
 });
 expect(at).toMatchObject({day:1,month:1,limited:1});
 await standAt(page,at.x,at.y);
 const press=async()=>page.keyboard.press('KeyF',{delay:350});
 const blocked=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.messages.briefs[0]?.key==='GYM1_1A');
 await expect.poll(async()=>{await press();return blocked();},{timeout:12000}).toBe(true);
 expect((await shop(page)).menu).toBe(false);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.sim.advanceClock(1440);
 });
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.clock.days===2);
 await expect.poll(async()=>{
  if(!(await shop(page)).menu)await press();
  return (await shop(page)).menu;
 },{timeout:12000}).toBe(true);
});

test.describe('touch tattoo parlour',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('the shop shows Grave clear of the help, charges once and restores the vest over the tattoo',async({page},info)=>{
  test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');
  test.setTimeout(125000);
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await inside(page,'TATTOO');
  await expect.poll(async()=>(await shop(page)).threads).toContain('TATTO');
  const body=async()=>(await inspectOutfit(page))[0];
  const vest=await body();
  // tattoo.scm's chair in TATTOO has the -18.266 Y offset.
  await standAt(page,-203.318,-25.328);
  const area=page.locator('.script-menus').getByText('Upper Left Arm',{exact:true});
  const grave=page.locator('.script-menus').getByText('Grave',{exact:true});
  const select=page.getByRole('button',{name:'Select',exact:true});
  const back=page.locator('.store-cancel');
  await expect(area).toBeVisible({timeout:20000});
  await expect.poll(async()=>(await body()).image).not.toEqual(vest.image);
  const bare=await body();
  await select.tap();
  await expect(grave).toBeVisible();
  // Inspect the pixels of the actual pre-fade draw pass. The right-hand
  // preview has opaque white paper around the ink, away from the help.
  await page.waitForFunction(()=>{
   const canvas=document.querySelector<HTMLCanvasElement>('canvas.script-text.before-fade');
   if(!canvas||canvas.hidden)return false;
   const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
   const pixel=ctx.getImageData(w*.88,h*.34,1,1).data;
   const help=document.querySelector('.help-box')?.getBoundingClientRect();
   return pixel.every(v=>v>240)&&!!help&&help.right<innerWidth*.85;
  },undefined,{timeout:12000});
  await page.screenshot({path:info.outputPath('tattoo-preview.png')});
  await select.tap();
  await expect.poll(async()=>(await shop(page)).money).toBe(4955);
  await expect.poll(async()=>(await body()).image,{timeout:15000}).not.toEqual(bare.image);
  await expect(area).toBeVisible({timeout:15000});
  await back.tap();
  await page.waitForFunction(()=>(window as any).__game.missionForProfiling().playerControl,undefined,{timeout:15000});
  await expect.poll(async()=>(await body()).geometry).toEqual(vest.geometry);
  const dressed=await body();
  expect(dressed.skeleton).toBe(vest.skeleton);
  expect(dressed.image).not.toEqual(vest.image);
  expect(await shop(page)).toMatchObject({money:4955,menu:false,gaveUp:[]});
  expect(errors).toEqual([]);
 });
 test('the Remove Tattoo row charges $400 and restores the original skin',async({page},info)=>{
  test.skip(!interiorsPublished,'Requires gta_int.img published with the world.');
  test.setTimeout(90000);
  await inside(page,'TATTOO');
  await expect.poll(async()=>(await shop(page)).threads).toContain('TATTO');
  const body=async()=>(await inspectOutfit(page))[0];
  const original=await body();
  await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   r.game.clothes.setTextureAndModel('4rip','',4);
   r.world.buildPlayerModel(0);
  });
  await expect.poll(async()=>(await body()).image).not.toEqual(original.image);
  await standAt(page,-203.318,-25.328);
  const remove=page.locator('.script-menu-text').filter({hasText:/remove tattoo/i});
  await expect(remove).toBeVisible({timeout:17000});
  await remove.tap();
  await page.waitForFunction(()=>{
   const menus=(window as any).__game.missionForProfiling().runtime.game.menus;
   return menus.checkForSelected(menus.currentMenuInUse)===9;
  });
  await page.locator('.store-accept').tap();
  await expect(page.locator('.script-menus').getByText('$400',{exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('remove-choose.png')});
  await page.locator('.store-accept').tap({timeout:4000});
  await expect.poll(async()=>(await shop(page)).money).toBe(4600);
  await expect(page.locator('.script-menus').getByText('Upper Left Arm',{exact:true})).toBeVisible({timeout:15000});
  await page.locator('.store-cancel').tap();
  await expect.poll(body,{timeout:15000}).toEqual(original);
  expect(await shop(page)).toMatchObject({money:4600,gaveUp:[]});
 });
});

for(const [door,count] of [['X7_11S',61],['X7_11B',179],['X711S2',113]] as const)
test('24/7 '+door+' fills its aisles, staffs the checkout and clears the room on exit',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,door);
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,v=g.scriptObjectViews();
  const fixtures=r.game.objects.all.filter((o:any)=>o.interiorFixture);
  const till=fixtures.find((o:any)=>o.model==='shlf5_till');
  const people=g.pedestrians().people.filter((p:any)=>p.interiorRole);
  const staff=people.filter((p:any)=>p.interiorRole==='shopkeeper');
  const position=staff[0]?.actor.player.position;
  const shoppers=people.filter((p:any)=>p.interiorRole==='shopper');
  return {fixtures:fixtures.length,staff:staff.length,shoppers:shoppers.length,model:staff[0]?.modelRef,
   behind:till&&position&&position.z+till.position.y>.6&&position.z+till.position.y<1.4&&
    Math.abs(position.x-till.position.x-1)<1.4,
   walking:shoppers.every((p:any)=>!!p.interiorWander),
   installed:fixtures.filter((o:any)=>v.groupFor(o.handle)&&v.bodyOf(o.handle)?.numColliders()).length,
   textures:v.fixtureTextures.entries.size,area:r.game.currentArea,ready:g.state().fadeAlpha===0&&g.entryExits().state===0,
   faults:g.state().subsystemFaults};
 });
 await expect.poll(sample,{timeout:30000}).toMatchObject({ready:true,fixtures:count,installed:count,
  staff:1,behind:true,walking:true,model:expect.stringMatching(/^[wb]mybu$/),faults:[]});
 await expect.poll(async()=>(await sample()).shoppers).toBeGreaterThanOrEqual(2);
 const insideState=await sample();
 expect(insideState.shoppers).toBeLessThanOrEqual(4);
 expect(insideState.textures).toBeGreaterThan(0);
 await page.screenshot({path:info.outputPath(door+'-aisles.png')});
 await page.evaluate(name=>{
  const g=(window as any).__game;
  const e=g.entryExits().pool.find((e:any)=>e.name===name&&e.area!==0);
  g.placePlayer((e.rect[0]+e.rect[2])/2,e.entranceZ-.95,-(e.rect[1]+e.rect[3])/2);
 },door);
 await expect.poll(sample,{timeout:35000}).toMatchObject({area:0,fixtures:0,staff:0,shoppers:0,textures:0,faults:[]});
 expect(errors).toEqual([]);
});

test('planning office populates visible desks by shift and releases the floor on return to the lobby',async({page},info)=>{
 test.setTimeout(135000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await inside(page,'PAPER');
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().fadeAlpha===0&&g.entryExits().state===0;});
 const lobby=await page.evaluate(()=>({...((window as any).__game).sim.player.position}));
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,v=g.scriptObjectViews();
  const fixtures=r.game.objects.all.filter((o:any)=>o.interiorFixture);
  const chairs=fixtures.filter((o:any)=>o.model.includes('chair'));
  const workers=g.pedestrians().people.filter((p:any)=>p.interiorRole==='office');
  const seats=workers.map((p:any)=>{
   const a=p.actor.player.position;
   return chairs.find((o:any)=>Math.hypot(o.position.x-a.x,o.position.y+a.z,o.position.z-a.y)<.35)?.handle;
  });
  return {rooms:g.terrainForProfiling().activeInteriorRooms().length,fixtures:fixtures.length,
   loaded:fixtures.every((o:any)=>v.groupFor(o.handle)&&v.bodyOf(o.handle)?.numColliders()),
   chairs:chairs.length,desks:fixtures.filter((o:any)=>o.model.includes('desk')).length,
   visible:workers.filter((p:any)=>p.alpha===255&&p.view.root.visible).length,
   workers:workers.length,seated:seats.every((s:any)=>s!==undefined)&&new Set(seats).size===workers.length,
   acting:workers.every((p:any)=>/^off_sit_(type|idle|bored)_loop$/i.test(p.view.reactionName)),
   textures:v.fixtureTextures.entries.size,faults:g.state().subsystemFaults};
 });
 const enter=()=>page.evaluate(()=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,369,187,1013.2);
 });
 const leave=()=>page.evaluate(p=>{
  const g=(window as any).__game;
  g.render().fixedCamera=undefined;g.placePlayer(p.x,p.y,p.z);
 },lobby);
 const empty={rooms:0,fixtures:0,workers:0,textures:0,faults:[]};
 expect(await sample()).toMatchObject(empty);
 await enter();
 await expect.poll(async()=>(await sample()).rooms,{timeout:15000}).toBe(5);
 await page.evaluate(()=>{
  const g=(window as any).__game,v=g.render();
  const room=g.terrainForProfiling().activeInteriorRooms().find((r:any)=>r.definition.groupId===1);
  const cam=room.pointAt(room.width/2,2,2.4),target=room.pointAt(room.width/2,room.depth/2,1);
  v.fixedCamera={position:v.camera.position.clone().set(cam.x,cam.z,-cam.y),
   target:()=>v.camera.position.clone().set(target.x,target.z,-target.y),fov:70};
 });
 await expect.poll(async()=>(await sample()).visible,{timeout:25000}).toBeGreaterThan(2);
 await expect.poll(sample).toMatchObject({rooms:5,loaded:true,seated:true,acting:true,faults:[]});
 const day=await sample();
 expect(day.chairs).toBe(day.desks);
 expect(day.chairs).toBeGreaterThan(20);
 expect(day.workers).toBeLessThanOrEqual(16);
 await page.screenshot({path:info.outputPath('planning-office.png')});
 // Look down the corridor while CJ stays on this floor. Only the staff retire.
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.render().fixedCamera.position.set(360,1015,-151);
 });
 await expect.poll(sample).toMatchObject({rooms:5,fixtures:day.fixtures,workers:0,faults:[]});
 await leave();
 await expect.poll(sample,{timeout:18000}).toMatchObject(empty);
 await page.evaluate(()=>{(window as any).__game.sim.timeMinutes=23*60;});
 await enter();
 await expect.poll(async()=>(await sample()).chairs,{timeout:20000}).toBeGreaterThan(20);
 await expect.poll(sample).toMatchObject({loaded:true,rooms:5,workers:0,faults:[]});
 await leave();
 await expect.poll(sample,{timeout:18000}).toMatchObject(empty);
 expect(errors).toEqual([]);
});

test('24/7 customers browse, share the till and release the cashier when interrupted',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const fetched:string[]=[];
 page.on('request',request=>{
  const file=request.url().split('/play/audio/shoppers/')[1];
  if(file)fetched.push(file);
 });
 // Let visitors look without triggering either speech context before staging.
 await inside(page,'X7_11B',()=>page.evaluate(()=>{(window as any).__game.pedestrians().shopRandom=()=>0;}));
 await page.waitForFunction(()=>(window as any).__game.pedestrians().people.some((p:any)=>p.shopVisit));
 // Seed the ordinary street slots with a voice that has both contexts.
 await page.evaluate(()=>{
  const g=(window as any).__game,ps=g.pedestrians(),area=g.missionForProfiling().runtime.game.currentArea;
  ps.updateShopVisitors(undefined,area,false);
  ps.roster.slots.fill('bmybu');
  ps.updateShopVisitors(g.terrainForProfiling().activeInteriorRooms(),area,true);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,people=g.pedestrians().people;
  // The shelf action requests speech once. Let the initial context 188 cooldown expire before staging it.
  return g.gameTimeMs()>=7000&&g.state().fadeAlpha===0&&people.some((p:any)=>p.interiorRole==='shopkeeper'&&p.alpha===255)&&
   people.filter((p:any)=>p.shopVisit&&p.alpha===255).length>=2;
 });
 // Stage proximity and random choices. The active gameplay tasks handle the
 // approach, turning, selection, reservation, animations and cancellation.
 const stage=(kind:'shelf'|'checkout',index:number)=>page.evaluate(({kind,index})=>{
  const g=(window as any).__game,ps=g.pedestrians(),visitors=ps.people.filter((p:any)=>p.shopVisit);
  const p=visitors[index],point=p.shopVisit.points.find((a:any)=>a.kind===kind);
  const {x,y,z}=point.position,dx=Math.sin(point.heading),dz=Math.cos(point.heading);
  if(kind==='shelf'){
   for(const other of visitors){
    ps.endShopStop(other);
    other.frozen=other!==p;
    other.shopVisit.last=undefined;other.shopVisit.paid=false;
   }
   ps.shopRandom=()=>.99;
  }
  p.frozen=false;
  ps.placeScriptedPed(p,{x:x-dx*.72,y,z:z-dz*.72});
  p.actor.player.heading=point.heading;
  p.interiorWander.goal=undefined;
  const v=g.render(),camera=v.camera.position.clone();
  const side=kind==='checkout'?-1:1;
  v.fixedCamera={position:camera.clone().set(x+side*dz*2.6-dx*.65,y+1.65,z-side*dx*2.6-dz*.65),
   target:()=>camera.clone().set(x+dx*.65,y+1.1,z+dz*.65),fov:58};
 },{kind,index});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,people=g.pedestrians().people,visitors=people.filter((p:any)=>p.shopVisit);
  const clerk=people.find((p:any)=>p.interiorRole==='shopkeeper');
  const states=visitors.map((p:any)=>{
   const at=p.actor.player,point=p.shopVisit.stop?.point;
   return {acting:p.view.reactionName??null,paid:!!p.shopVisit.paid,moving:!!p.interiorWander.goal,
    aligned:!!point&&Math.cos(at.heading-point.heading)>.998&&Math.hypot(at.position.x-point.position.x,at.position.z-point.position.z)<.22};
  });
  return {first:states[0],second:states[1],clerk:clerk?.view.reactionName??null,
   claims:visitors.filter((p:any)=>p.shopVisit.stop?.point.kind==='checkout').length,faults:g.state().subsystemFaults};
 });
 const comments=()=>page.evaluate(()=>(window as any).__game.state().audio.native?.shopComments);
 expect(fetched).toEqual([]);
 await stage('shelf',0);
 await expect.poll(read,{intervals:[75,100,150],timeout:8000}).toMatchObject({first:{acting:'shop_shelf',aligned:true,paid:false}});
 await expect.poll(comments).toBe(1);
 await page.screenshot({path:info.outputPath('browsing.png')});
 await expect.poll(read,{timeout:10000}).toMatchObject({first:{acting:null,moving:true}});
 await stage('checkout',0);
 await expect.poll(read,{timeout:9000}).toMatchObject({first:{acting:'shop_pay',aligned:true,paid:true},clerk:'shop_cashier',claims:1});
 await expect.poll(comments).toBe(2);
 expect(fetched).toEqual(['shoppers.json','bank-451.bin']);
 await page.screenshot({path:info.outputPath('register.png')});
 await page.evaluate(()=>{
  const ps=(window as any).__game.pedestrians(),p=ps.people.find((o:any)=>o.shopVisit);
  ps.giveOrder(p,{kind:'standStill',seconds:12});
 });
 await expect.poll(read).toMatchObject({first:{acting:null},clerk:null,claims:0});
 await page.evaluate(()=>{
  const ps=(window as any).__game.pedestrians(),p=ps.people.find((o:any)=>o.shopVisit);
  const q=p.actor.player.position;
  ps.placeScriptedPed(p,{...q,z:q.z-2.5});
 });
 await stage('checkout',1);
 await expect.poll(read,{timeout:9000}).toMatchObject({second:{acting:'shop_pay',aligned:true,paid:true},clerk:'shop_cashier',claims:1});
 await expect.poll(read,{timeout:20000}).toMatchObject({second:{acting:null,moving:true,paid:true},clerk:null,claims:0,faults:[]});
 expect((await shop(page)).money).toBe(5000);
 expect(errors).toEqual([]);
});
