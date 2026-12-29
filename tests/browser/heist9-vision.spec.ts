import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test.beforeEach(async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
});

test('HEIST9 gives touch players nine seconds to dismiss the night vision help without blocking dialogue',async({page})=>{
 const show=(at=11126)=>page.evaluate(at=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.world.loadMissionText('HEIST9');
  // Run just the real goggles or parachute command with the same dispatch rules as the full mission.
  r.loadAndLaunchMission(101);
  const t=r.active.find((e:any)=>e.thread.base>0).thread;
  t.ip=t.base+at;t.name='HEIST9';t.usesMissionCleanup=false;
  t.scriptSpace.set([0x4e,0],t.ip+16);
  r.game.messages.addMessageJump('HM9_51',7000,1,true,g.gameTimeMs());
  return g.gameTimeMs();
 },at);
 const box=page.locator('.help-box'),prompt=page.locator('.prompt');
 const tapHelp=async()=>{
  const b=(await box.boundingBox())!;
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
 };
 await show();
 await expect(box).toContainText('tap FIRE to activate',{timeout:2300});
 await expect(box).toBeVisible();
 await expect(prompt).toContainText('lift this door');
 await tapHelp();
 await expect(box).toBeHidden({timeout:1200});
 await expect(prompt).toContainText('lift this door');
 const start=await show();
 await expect(box).toBeVisible();
 await page.touchscreen.tap(470,202);
 await page.waitForFunction(begin=>(window as any).__game.gameTimeMs()-begin>8000,start);
 await expect(box).toBeVisible();
 await page.waitForFunction(begin=>(window as any).__game.gameTimeMs()-begin>9300,start);
 await expect(box).toBeHidden();
 await show(40420);
 await expect(box).toBeVisible();
 await expect(box).toContainText('Double tap the center');
 await expect(prompt).toContainText('lift this door');
});

test('tapping ordinary timed help hides it without changing a permanent interaction prompt',async({page})=>{
 for(const permanent of [true,false]){
  await page.evaluate(permanent=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   r.world.loadMissionText('HEIST9');r.game.help.set(permanent?'HM9_29':'HM9_53',false,permanent,false,r.game.messages);
  },permanent);
  const box=page.locator('.help-box');
  await expect(box).toContainText(permanent?'swipecard':'Drag LIFT');
  await expect(box).toBeVisible();
  const b=(await box.boundingBox())!;
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  if(permanent)await expect(box).toBeVisible();
  else await expect(box).toBeHidden({timeout:1200});
 }
});

test('menu, phone and control taps do not dismiss a timed hint underneath',async({page})=>{
 const box=page.locator('.help-box');
 const tryTap=async()=>{
  await expect(box).toBeVisible();
  const b=(await box.boundingBox())!;
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  await expect(box).toBeVisible();
 };
 const menu=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.hud().help('Temporary control hint',60000);
  return r.game.menus.create(0,'',42,118,150,1,true,true);
 });
 await expect(page.locator('.touch-controls')).toHaveAttribute('data-menu','on');
 await tryTap();
 await page.evaluate(menu=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.menus.switchOff(menu);r.world.givePedScriptedTask(1,{kind:'useMobilePhone',start:true},1833);
 },menu);
 await expect(page.locator('button[aria-description="End call"]')).toBeAttached();
 await tryTap();
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(1,{kind:'useMobilePhone',start:false},1833));
 await page.waitForFunction(()=>(window as any).__game.hud().allowHelpTap);
 const crouch=page.getByRole('button',{name:'Crouch',exact:true});
 const b=(await crouch.boundingBox())!;
 await box.evaluate((e,b)=>{Object.assign(e.style,{left:b.x+'px',top:b.y+'px',height:b.height+'px'});},b);
 await crouch.tap();
 await expect(crouch).toHaveAttribute('aria-pressed','true');
 await expect(box).toBeVisible();
});
