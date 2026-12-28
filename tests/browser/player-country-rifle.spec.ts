import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function advance(page:Page,ms:number){
 const until=await page.evaluate(ms=>(window as any).__game.gameTimeMs()+ms,ms);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,until);
}

test.beforeEach(async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.keyboard.press('Backquote');
 await page.locator('[data-weapon="33"]').click();
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return w.ready&&w.inventory.selected===33&&g.sim.player.grounded&&!g.state().terrainHold;
 });
 await page.mouse.move(720,450);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),world=g.missionForProfiling().runtime.world;
  world.setPedAmmo(1,33,5);
  const trace=w.onTrace,fire=w.fire;
  let requested=-1;
  window.addEventListener('keydown',e=>{if(e.code==='ControlLeft'&&!e.repeat)requested=-1;},true);
  w.fire=function(...args:unknown[]){
   if(requested<0)requested=g.gameTimeMs();
   return fire.apply(this,args);
  };
  g.rifle={before:w.inventory.shots,shots:[]};
  w.onTrace=function(from:any,to:any,source:string){
   if(source==='player'){
    const camera=g.render().camera,direction=camera.getWorldDirection(camera.position.clone());
    const path=direction.clone().subVectors(to,from).normalize();
    g.rifle.shots.push({at:g.gameTimeMs(),requested,alignment:direction.dot(path),offset:camera.position.distanceTo(from),
     mode:w.firstPerson,reload:w.inventory.reloading});
   }
   return trace?.call(this,from,to,source);
  };
 });
});

async function sample(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),r=g.render(),a=w.inventory.snapshot();
  return {at:g.gameTimeMs(),id:a.id,rounds:a.shots-g.rifle.before,shots:g.rifle.shots,ammo:a.clip+a.reserve,
   reloading:a.reloading,mode:w.firstPerson??null,camera:r.firstPerson??null,ready:r.firstPersonReady,fov:r.fov};
 });
}

test('holding the country rifle trigger from the hip into aim spends no ammunition',async({page},info)=>{
 await page.keyboard.down('ControlLeft');
 await advance(page,650);
 const hip=await sample(page);
 await page.mouse.down({button:'right'});
 await advance(page,650);
 const aimed=await sample(page);
 await page.keyboard.up('ControlLeft');
 await page.mouse.up({button:'right'});
 await info.attach('rifle-hip.json',{body:JSON.stringify({hip,aimed}),contentType:'application/json'});
 expect(hip).toMatchObject({id:33,mode:null,camera:null,rounds:0,shots:[],ammo:5,reloading:0});
 expect(aimed).toMatchObject({id:33,mode:'m16',camera:'m16',rounds:0,shots:[],ammo:5,reloading:0});
});

test('the country rifle consumes a simultaneous aim and fire tap on sight entry',async({page},info)=>{
 // ProcessPlayerWeapon 0x689804, 0x68a198–1fc sets camera mode 34 and
 // returns before firing. A trigger on that same step cannot queue a shot.
 await page.evaluate(()=>{
  const canvas=document.querySelector('canvas')!;
  canvas.focus();
  canvas.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true}));
  for(const type of ['keydown','keyup'])canvas.dispatchEvent(new KeyboardEvent(type,{code:'ControlLeft',bubbles:true}));
 });
 await advance(page,700);
 const entry=await sample(page);
 await page.evaluate(()=>document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true})));
 await info.attach('rifle-entry.json',{body:JSON.stringify(entry),contentType:'application/json'});
 expect(entry).toMatchObject({mode:'m16',camera:'m16',ready:true,rounds:0,shots:[],ammo:5});
});

test('the country rifle uses the centered M16 sight and requires a fresh press after reload',async({page},info)=>{
 await page.mouse.down({button:'right'});
 await advance(page,450);
 const sight=await sample(page);
 await page.mouse.wheel(0,-120);
 await page.keyboard.down('PageUp');
 await advance(page,350);
 await page.keyboard.up('PageUp');
 const zoom=await sample(page);
 const layout=await page.locator('.weapon-crosshair').evaluate(el=>{
  const r=el.getBoundingClientRect();
  return {mounted:el.matches('.native-site.mounted-site'),wrong:el.matches('.scope,.native-scope,.native-rocket,.dot'),
   parts:[...el.querySelectorAll('i')].filter(i=>i.offsetWidth&&getComputedStyle(i).backgroundImage!=='none').length,
   x:r.x+r.width/2-innerWidth/2,y:r.y+r.height/2-innerHeight/2,
   width:r.width,height:r.height,size:64*innerHeight/448};
 });
 await page.keyboard.down('ControlLeft');
 await advance(page,1650);
 const held=await sample(page);
 await page.keyboard.up('ControlLeft');
 await advance(page,150);
 await page.keyboard.press('ControlLeft');
 await advance(page,400);
 const repeated=await sample(page);
 await page.mouse.up({button:'right'});
 await advance(page,350);
 const released=await sample(page);
 await info.attach('country-rifle.json',{body:JSON.stringify({sight,zoom,layout,held,repeated,released}),contentType:'application/json'});
 for(const view of [sight,zoom])expect(view).toMatchObject({id:33,mode:'m16',camera:'m16',ready:true,fov:70,ammo:5});
 expect(layout).toMatchObject({mounted:true,wrong:false,parts:4});
 expect(Math.hypot(layout.x,layout.y)).toBeLessThan(1);
 expect(Math.abs(layout.width-layout.size)).toBeLessThan(1);
 expect(Math.abs(layout.height-layout.size)).toBeLessThan(1);
 expect(held).toMatchObject({rounds:1,ammo:4,reloading:0});
 expect(held.shots).toHaveLength(1);
 expect(repeated).toMatchObject({rounds:2,ammo:3});
 expect(repeated.shots).toHaveLength(2);
 for(const shot of repeated.shots){
  expect(shot.mode).toBe('m16');
  expect(shot.at-shot.requested).toBeGreaterThanOrEqual(43);
  expect(shot.at-shot.requested).toBeLessThanOrEqual(77);
  expect(shot.reload).toBeGreaterThanOrEqual(1);
  expect(shot.offset).toBeLessThan(.001);
  expect(shot.alignment).toBeGreaterThan(.99999);
 }
 expect(released).toMatchObject({mode:null,camera:null,id:33,ammo:3});
 await expect(page.locator('.weapon-crosshair.mounted-site')).toHaveCount(0);
});
