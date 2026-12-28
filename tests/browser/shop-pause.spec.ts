import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});

// Web script.img phase, clerk handle and counter coordinate globals. A wardrobe
// has no clerk, and is reached through a second door inside the Johnson house.
const visits=[
 {script:'JFUD',door:'FDCHICK',phase:40184,clerk:40128,point:2712,help:'FOOD_H',cost:2},
 {script:'TATTO',door:'TATTOO',phase:38608,clerk:38580,point:2712,help:'TATTA',cost:45},
 {script:'BARB',door:'BARBERS',phase:38976,clerk:38924,point:2712,help:'BARB_H1',cost:150},
 {script:'CLOTH',door:'CSSPRT',phase:39960,clerk:39924,point:40032,help:'CLOTHA',cost:150},
 {script:'WARROBE',door:'CHANGER',phase:39248,clerk:0,point:39516,help:'WARDH1',cost:0},
 {script:'AMUNAT',door:'AMMUN3',phase:38316,clerk:38160,point:2712,help:'AMMU_H',cost:200},
] as const;
type Visit=typeof visits[number];

function state(page:Page,visit:Visit){
 return page.evaluate(({script,clerk,phase})=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),shops=r.active.filter((a:any)=>a.thread.name===script),game=r.game;
  return {area:s.lighting.area,stack:s.entryExits.stack,shops:shops.length,ip:shops[0]?.thread.ip,
   ready:s.player.grounded&&!s.entryExits.loading&&!s.terrainHold&&!s.fadeAlpha,
   vendor:clerk?!!m.peds.entity(r.globals.getInt32(clerk,true)):false,phase:r.globals.getInt32(phase,true),
   control:m.playerControl,mini:game.miniGameInProgress,menu:game.menus.inUse.some(Boolean),help:game.help.message,
   money:g.sim.money,spent:game.stats.get(62),oddJob:r.oddJobPending,weapon:s.weapons?.id,
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },visit);
}
async function enter(page:Page,visit:Visit){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const settled=(area:number)=>expect.poll(()=>state(page,visit),{timeout:45000}).toMatchObject({area,ready:true});
 await settled(0);
 await page.evaluate(door=>{
  const g=(window as any).__game,{world,game,globals}=g.missionForProfiling().runtime;
  g.sim.money=5000;
  world.switchEntryExit(door,true);
  if(door==='CHANGER'||door==='CSSPRT')globals.setInt32(2656*4,1,true);
  if(door==='CHANGER'){
   game.shopping.loadPrices('Clothes');
   game.shopping.buy(game,game.shopping.getKey('hoodyagreen',4));
   game.clothes.setTextureAndModel('vest','vest',0);
   world.buildPlayerModel(0);
   g.placePlayer(2495.33,g.groundAt(2495.33,1690.75,16),1690.75);
   return;
  }
  const e=g.entryExits().pool.find((e:any)=>e.name===door&&e.area===0&&(door!=='AMMUN3'||e.rect[1]< -1000));
  world.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
 },visit.door);
 if(visit.door==='CHANGER'){
  await settled(3);
  await page.evaluate(()=>{
   const g=(window as any).__game;
   g.placePlayer(2495.9,g.groundAt(2495.9,1707.16,1015),1707.16);
  });
  await page.waitForFunction(()=>(window as any).__game.state().entryExits.state===0);
  await page.evaluate(()=>{
   const g=(window as any).__game;
   g.placePlayer(2492.39,g.groundAt(2492.39,1708.46,1019),1708.46);
  });
 }
 await expect.poll(()=>state(page,visit),{timeout:45000}).toMatchObject({shops:1,phase:2,vendor:!!visit.clerk,ready:true});
 await page.evaluate(point=>{
  const g=(window as any).__game,v=g.missionForProfiling().runtime.globals;
  const x=v.getFloat32(point,true),z=-v.getFloat32(point+4,true),y=g.groundAt(x,z,g.state().player.position.y+1.5);
  if(y==null)throw Error('No floor at shop marker');
  g.placePlayer(x,y,z);
 },visit.point);
}

for(const visit of visits)test(visit.script+' reopens its counter from the 09BD checkpoint without charging twice',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,200));});
 await enter(page,visit);
 const read=()=>state(page,visit),home=visit.script==='WARROBE';
 const money=home?4955:5000;
 // Only AMUNAT has an explicit 0A77 immediately before this silent save.
 const oddJob=visit.script==='AMUNAT';
 const open={shops:1,vendor:!!visit.clerk,help:visit.help,control:false,menu:true,mini:true,
  money,spent:5000-money,oddJob,faults:[]};
 await expect.poll(read,{timeout:30000}).toMatchObject(open);
 const {area,stack}=(await read())!;
 expect(stack.at(-1)).toBe(visit.door);
 const saved=await page.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null');
  return d&&{quick:d.quick,money:d.money,area:d.savedLocation.area,oddJob:!!d.savedLocation.oddJobPending};
 });
 console.log(visit.script,'before',saved);
 expect(saved).toMatchObject({quick:{script:visit.script,kind:2,silent:true},money,area,oddJob});
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await expect.poll(read,{timeout:45000}).toMatchObject({...open,area,stack});
 console.log(visit.script,'resumed',await read());

 const select=()=>page.locator('.store-accept').tap({timeout:10000});
 const next=async(help:string)=>{
  await select();
  await expect.poll(read,{timeout:15000}).toMatchObject({help,money,menu:true});
 };
 switch(visit.script){
  case 'WARROBE':await next('WARDH2');await next('WARDH3');await next('WARDH4');break;
  case 'CLOTH':await next('CLOTHB');await next('CLOTHC');break;
  case 'TATTO':await next('TATTB');break;
  case 'BARB':
   await page.locator('.script-menu-text').filter({hasText:/^Afro$/i}).tap({timeout:10000});
   await next('BARB_H2');break;
  case 'AMUNAT':await next('AMMU_H2');await next('AMMU_H3');break;
 }
 await select();
 const paid=money-visit.cost;
 if(home)await expect(page.locator('.script-menus')).toContainText('Changed',{timeout:15000});
 await expect.poll(read,{timeout:20000}).toMatchObject({money:paid,...(visit.script==='AMUNAT'?{weapon:22}:{})});
 if(home)expect(await page.evaluate(()=>{
  const {clothes,shopping,stats}=(window as any).__game.missionForProfiling().runtime.game;
  const key=shopping.getKey('hoodyagreen',4);
  return {owned:shopping.hasPlayerBought(key),wearing:clothes.textureKeys[0]===key,spent:stats.get(14)};
 })).toEqual({owned:true,wearing:true,spent:45});
 // Some scripts hide the buttons during the sale, then return CJ to a submenu.
 // JFUD Back gives control back at +11547 (Android +10978). Its minigame
 // flag survives until the interior cleanup at +10120 (Android +9534).
 const food=visit.script==='JFUD';
 const back=page.locator('.store-cancel');
 await expect.poll(async()=>{
  const current=await read();
  if(current?.menu&&await back.isVisible())await back.tap({timeout:3000});
  return current;
 },{timeout:25000,intervals:[1200]}).toMatchObject({mini:food,menu:false,control:true,money:paid,spent:5000-paid,shops:1,faults:[]});
 if(food){
  await page.evaluate(()=>{
   const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name==='FDCHICK'&&p.area===9);
   g.placePlayer((e.rect[0]+e.rect[2])/2,e.entranceZ-.95,-(e.rect[1]+e.rect[3])/2);
  });
  await expect.poll(read,{timeout:45000}).toMatchObject({area:0,ready:true,stack:[],control:true,shops:0,
   vendor:false,menu:false,mini:false,money:paid,spent:2,faults:[]});
 }
 console.log(visit.script,'finished',await read());
 expect(errors).toEqual([]);
});
