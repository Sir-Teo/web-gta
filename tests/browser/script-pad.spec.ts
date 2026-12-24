import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
/** CPad reaches the script: IS_BUTTON_PRESSED and GET_PAD_STATE read what the held keys make, on foot and at the
 * wheel (CControllerConfigManager's two mappings). */
test('the script reads the pad the keys make',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 const pad=()=>page.evaluate(()=>({...(window as any).__game.missionForProfiling().runtime.game.pads.pads[0]}));
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await expect.poll(()=>page.evaluate(()=>!!(window as any).__game.missionForProfiling()),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 await page.keyboard.down('ShiftLeft');await page.keyboard.down('KeyW');
 await expect.poll(async()=>{const p=await pad();return [p.cross,p.leftStickY];},{timeout:5000}).toEqual([255,-128]);
 await page.keyboard.up('ShiftLeft');await page.keyboard.up('KeyW');
 await expect.poll(async()=>{const p=await pad();return [p.cross,p.leftStickY];},{timeout:5000}).toEqual([0,0]);
 await expect.poll(async()=>(await state()).nativeCar!=null,{timeout:30000}).toBe(true);
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>(await state()).nativeCar.occupied,{timeout:15000}).toBe(true);
 // At the wheel W is VEHICLE_ACCELERATE (cross) and the left stick stays still.
 await page.keyboard.down('KeyW');
 await expect.poll(async()=>{const p=await pad();return [p.cross,p.leftStickY];},{timeout:5000}).toEqual([255,0]);
 await page.keyboard.up('KeyW');
 const scm=await page.evaluate(()=>(window as any).__game.missionForProfiling().snapshot());
 expect(scm.stopped).toBeNull();expect(scm.gaveUp).toEqual([]);
 expect(errors).toEqual([]);
});

// Run DRIV2's own package check on a motorbike. Keyboard, pad and touch share the same script.
async function prepareSnatch(page:Page,touch=false){
 await page.goto(touch?'/?touch=1':'/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded,undefined,{timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const bike=await page.evaluate(()=>{const g=(window as any).__game,p=g.sim.player.position;return g.missionForProfiling().vehicles.create(461,{x:p.x+3,y:-p.z,z:-100},0) as number;});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.body.isEnabled(),bike,{timeout:60000});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),bike);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.fleet()?.occupiedBike?.modelId??null),{timeout:20000}).toBe(461);
 // A thread that waits as the mission does: wait 0; the shipped `if IS_BUTTON_PRESSED 0 4`; back to the top until it holds;
 // then 0@ = 1 and end.
 const snatch=()=>page.evaluate(async()=>{
  const g=(window as any).__game;
  const script=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer()),check=[...script.subarray(1698798,1698808)];
  if(check.join()!=='214,0,4,0,225,0,4,0,4,4')throw new Error(`The snatch check moved: ${check}`);
  g.__snatch=g.missionForProfiling().runtime.start(0,[],{space:Uint8Array.of(1,0,4,0,...check,0x4d,0,1,0,0,0,0,6,0,3,0,0,4,1,0x4e,0)}).thread;
 });
 const snatched=()=>page.evaluate(()=>(window as any).__game.__snatch.locals.getInt32(0,true) as number);
 const help='tap ~k~~VEHICLE_FIREWEAPON_ALT~ to snatch it.';
 const named=()=>page.evaluate(async help=>{const gxt='/src/assets/gxt.ts',{gxtHudText}=await import(gxt);return gxtHudText(help) as string;},help);
 return {snatch,snatched,named};
}

test('the alternate fire reaches DRIV2’s snatch from a motorbike',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{const w=window as any;
  w.__pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[w.__pad]});});
 const {snatch,snatched,named}=await prepareSnatch(page);
 const pad=(index:number,on:boolean)=>page.evaluate(({index,on})=>{(window as any).__pad.buttons[index]={pressed:on,value:on?1:0};},{index,on});
 const inputs=[
  {label:'left Ctrl',name:'LEFT CTRL',down:()=>page.keyboard.down('ControlLeft'),up:()=>page.keyboard.up('ControlLeft')},
  {label:'the pad’s fire button',name:'B',down:()=>pad(1,true),up:()=>pad(1,false)},
 ];
 for(const {label,name,down,up} of inputs){
  await snatch();
  // Right Ctrl fires, and is not the button the mission asks for.
  await page.keyboard.down('ControlRight');await page.waitForTimeout(800);expect(await snatched()).toBe(0);await page.keyboard.up('ControlRight');
  await down();try{await expect.poll(snatched,{message:label,timeout:8000}).toBe(1);await expect.poll(named).toBe(`tap ${name} to snatch it.`);}finally{await up();}
 }
 expect(errors).toEqual([]);
});

test.describe('Motorbike pad outside the package chase',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('Fire retains alternate fire when no script offers Grab',async({page},testInfo)=>{
  test.setTimeout(120000);
  const {snatch,snatched}=await prepareSnatch(page,true);
  const fire=page.getByRole('button',{name:'Fire',exact:true});
  await expect(fire).toBeVisible();
  await expect(page.getByRole('button',{name:'Grab',exact:true})).toBeHidden();
  await page.waitForFunction(start=>(window as any).__game.gameTimeMs()-start>=750,await page.evaluate(()=>(window as any).__game.gameTimeMs()));
  await page.screenshot({path:testInfo.outputPath('motorbike.png')});
  await snatch();
  expect(await snatched()).toBe(0);
  await fire.tap();
  await expect.poll(snatched,{timeout:8000}).toBe(1);
 });
});
