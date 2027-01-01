import {expect,test,type Page} from '@playwright/test';
import {games,stageCasinoTable} from './casinoTable';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

const key='web-gta.progress.v1';
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function slots(page:Page,name:string){
 const dialog=page.getByRole('dialog',{name,exact:true});
 await expect(dialog).toBeVisible();
 const list=dialog.locator('[data-campaign-slots]');
 await expect(list.getByRole('button',{name:/^Slot /})).toHaveCount(8);
 if(name==='Load Game'){
  const auto=list.getByRole('button',{name:'Autosave',exact:true});
  await expect(auto).toBeDisabled();
  await expect(auto).toContainText(/Empty Slot/i);
 }else await expect(list.getByRole('button')).toHaveCount(8);
 await expect(list.locator('button:enabled')).toHaveCount(2);
 for(const n of [1,8])await expect(button(page,'Slot '+n+' Saved game')).toBeEnabled();
}

test('touch Resume prefers the casino checkpoint, manual Load and New Game stay independent',async({page})=>{
 test.setTimeout(160000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await stageCasinoTable(page,games[0],true,true);
 await page.locator('.touch-controls .enter').tap();
 await expect(page.getByRole('button',{name:'Increase wager',exact:true})).toBeVisible({timeout:15000});
 // Keep the actual BLACKJ slot intact. Give the two ends of the manual list distinct balances.
 const quick=await page.evaluate(key=>{
  const manual=(money:number)=>JSON.stringify({version:1,money,savedLocation:{x:2510,y:-1680,z:13.2,heading:1,timeMinutes:600}});
  localStorage.setItem(key,manual(1011));localStorage.setItem(key+'.slot8',manual(1088));
  const {money,quick,checksum,savedLocation}=JSON.parse(localStorage.getItem(key+'.slot9')!);
  return {money,script:quick.script,kind:quick.kind,checksum,area:savedLocation.area};
 },key);
 expect(quick).toMatchObject({money:5000,script:'BLACKJ',kind:2,checksum:expect.any(Number)});
 expect(quick.area).toBeGreaterThan(0);
 const resume=button(page,'Resume'),start=button(page,'Start Game');
 const drivers=()=>page.evaluate(()=>(window as any).__game.state().occupants);
 const loads=new Set<string>();
 page.on('request',request=>{
  const path=new URL(request.url()).pathname;
  if(path.endsWith('/play/audio/banks.json'))loads.add('audio');
  if(path.endsWith('/play/vehicles/greenwood/manifest.json'))loads.add('car');
 });
 const title=async()=>{
  loads.clear();
  await page.reload();
  await expect(start).toBeEnabled({timeout:45000});
  await expect(resume).toBeVisible();
 };
 const playing=async(money:number,area:number)=>{
  await page.waitForFunction(({money,area})=>{
   const g=(window as any).__game,s=g?.state();
   return g?.sim.money===money&&s.lighting.area===area&&g.sim.player.grounded&&!s.fadeAlpha&&!s.terrainHold&&g.missionForProfiling()?.playerControl;
  },{money,area},{timeout:45000});
  await expect(page.locator('#title-resume')).toHaveJSProperty('hidden',true);
  await expect.poll(drivers,{timeout:15000}).toMatchObject({ready:true,error:null});
 };
 await title();
 await start.tap();
 await button(page,'Delete Game').tap();
 await slots(page,'Delete Game');
 await page.getByRole('dialog',{name:'Delete Game'}).getByRole('button',{name:'Back'}).tap();
 await button(page,'Load Game').tap();
 await slots(page,'Load Game');
 await button(page,'Slot 8 Saved game').tap();
 // Load replaces the document. Even after browsing both lists, the title
 // should not have started a second set of gameplay downloads.
 expect([...loads]).toEqual([]);
 expect(await drivers()).toMatchObject({ready:false,error:null});
 await button(page,'Load selected game').tap();
 await playing(1088,0);
 await title();
 for(const name of ['Start Game','New Game','Start new game'])await button(page,name).tap();
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.missionForProfiling()?.runtime.active.some((a:any)=>a.thread.name==='INTRO');
 },undefined,{timeout:45000});
 await expect.poll(()=>[...loads].sort()).toEqual(['audio','car']);
 await expect.poll(drivers,{timeout:15000}).toMatchObject({ready:true,error:null});
 expect([1011,1088,5000]).not.toContain(await page.evaluate(()=>(window as any).__game.sim.money));
 await expect(page.locator('#title-resume')).toHaveJSProperty('hidden',true);
 await title();
 await resume.tap();
 await playing(5000,quick.area);
 // A stale checksum with valid JSON must leave the separate manual picker available.
 const checksum=await page.evaluate(key=>{
  const slot=key+'.slot9',record=JSON.parse(localStorage.getItem(slot)!);
  record.money+=1;
  localStorage.setItem(slot,JSON.stringify(record));
  return record.checksum;
 },key);
 expect(checksum).toBe(quick.checksum);
 await title();
 await resume.tap();
 await slots(page,'Load Game');
 await button(page,'Slot 1 Saved game').tap();
 await button(page,'Load selected game').tap();
 await playing(1011,0);
 // With the two manual slots gone, the damaged quick save cannot advertise Resume.
 await page.evaluate(key=>{localStorage.removeItem(key);localStorage.removeItem(key+'.slot8');},key);
 await page.reload();
 await expect(start).toBeEnabled({timeout:45000});
 await expect(page.locator('#title-resume')).toHaveJSProperty('hidden',true);
 expect(errors).toEqual([]);
});
