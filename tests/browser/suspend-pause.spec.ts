import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
const root='web-gta.progress.v1',slot=root+'.slot9';
const read=(page:Page)=>page.evaluate(key=>{
 const record=JSON.parse(localStorage.getItem(key)??'null');
 if(!record)return null;
 const {quick,money,checksum,savedLocation:{x,y,z,armour}}=record;
 return {quick,money,checksum,x,y,z,armour};
},slot);
const ready=(page:Page)=>page.waitForFunction(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),s=g?.state();
 return m?.playerControl&&s.player.grounded&&!s.terrainHold&&!s.fadeAlpha&&!s.paused&&!s.entryExits.state;
},undefined,{timeout:45000});

// Playwright normally forces every tab to stay focused and visible. If the
// switch did not hide this page, deliver the browser events in Chromium order.
async function background(page:Page){
 const other=await page.context().newPage();
 await other.bringToFront();
 const simulated=await page.evaluate(()=>{
  if(document.hidden)return false;
  window.dispatchEvent(new Event('blur'));
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
  document.dispatchEvent(new Event('visibilitychange'));
  return true;
 });
 const saved=await read(page);
 await page.bringToFront();
 if(simulated)await page.evaluate(()=>{
  Reflect.deleteProperty(document,'hidden');
  Reflect.deleteProperty(document,'visibilityState');
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
 });
 await other.close();
 console.log('background',JSON.stringify({simulated,saved}));
 await expect(page.getByRole('button',{name:'Resume game',exact:true})).toBeVisible();
 if(!saved)throw Error('No quick resume record after backgrounding');
 return saved;
}

test('backgrounding saves the campaign once per episode and title Resume restores CJ without touching manual slots',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(key=>{
  let departing=false;
  window.addEventListener('pagehide',()=>{departing=true;});
  document.addEventListener('visibilitychange',()=>{
   if(departing&&document.hidden)sessionStorage.hiddenAfterPagehide='yes';
  });
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   set.call(this,k,v);
   if(this===localStorage&&k===key)sessionStorage.writes=String(Number(sessionStorage.writes??0)+1);
  };
 },slot);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await button(name).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await ready(page);
 const manual=await page.evaluate(key=>{
  const g=(window as any).__game;
  g.sim.money=1421;g.sim.player.health=73;g.sim.player.armour=41;
  return [1,8].map(n=>{
   const row=JSON.stringify({version:1,money:n*100,savedLocation:{x:2495,y:-1680,z:13.3,timeMinutes:420,heading:0}});
   localStorage.setItem(n===1?key:key+'.slot8',row);
   return row;
  });
 },root);
 expect(await read(page)).toBeNull();
 const quick={script:'SUSPEND',kind:2,silent:true};
 const first=await background(page);
 expect(first).toMatchObject({money:1421,quick:{...quick,health:73},armour:41});
 expect(Math.hypot(first.x-2510,first.y+1680)).toBeLessThan(.3);
 await button('Resume game').tap();
 await ready(page);
 const position=await page.evaluate(()=>{
  const g=(window as any).__game;
  g.sim.money=2289;g.sim.player.health=61;g.sim.player.armour=32;
  const x=2495,z=1680;
  g.placePlayer(x,g.groundAt(x,z,20)+.025,z);
  return {x,y:-z};
 });
 await ready(page);
 const second=await background(page);
 expect(second).toMatchObject({money:2289,quick:{...quick,health:61},armour:32});
 expect(Math.hypot(second.x-position.x,second.y-position.y)).toBeLessThan(.3);
 await button('Resume game').tap();
 await ready(page);
 // A reload delivers pagehide before hidden. It must leave the old record
 // intact even when the live game has different money and health.
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.sim.money=999;g.sim.player.health=45;
 });
 await page.reload();
 await expect(button('Resume')).toBeVisible({timeout:45000});
 expect(await page.evaluate(()=>sessionStorage.hiddenAfterPagehide)).toBe('yes');
 expect(await read(page)).toEqual(second);
 await button('Resume').tap();
 await ready(page);
 const restored=await page.evaluate(key=>{
  const g=(window as any).__game,p=g.sim.player;
  return {money:g.sim.money,health:p.health,armour:p.armour,x:p.position.x,y:-p.position.z,z:p.position.y,
   manual:[localStorage.getItem(key),localStorage.getItem(key+'.slot8')],writes:Number(sessionStorage.writes),faults:g.state().subsystemFaults};
 },root);
 console.log('restored',JSON.stringify(restored));
 expect(restored).toMatchObject({money:2289,health:61,armour:32,manual,writes:2,faults:[]});
 expect(Math.hypot(restored.x-second.x,restored.y-second.y,restored.z-second.z)).toBeLessThan(.4);
 expect(await read(page)).toEqual(second);
 expect(errors).toEqual([]);
});
