import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {installTerrainReplyGate} from './terrainReplyGate';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
const slot='web-gta.progress.v1.slot9';
const quick={kind:2,script:'ENEX',silent:true};
const status=(page:Page)=>page.evaluate(()=>{
 const w=window as any,g=w.__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),d=s.entryExits;
 return {ready:!s.terrainHold&&!s.fadeAlpha&&!d.loading&&s.player.grounded,
  area:s.lighting.area,visible:r.game.currentArea,ped:r.world.pedAreaCode(1),stack:d.stack,state:d.state,
  loading:d.loading,held:w.terrainReplyGate?.replies.length,writes:w.doorWrites,position:r.world.pedPosition(1),
  shop:r.game.shopping.shopLoaded,cashier:!!m.peds.entity(r.globals.getInt32(40128,true)),
  kitchens:r.active.filter((a:any)=>a.thread.name==='JFUD').length,phase:r.globals.getInt32(40184,true),
  menu:r.game.menus.inUse.some(Boolean),mini:r.game.miniGameInProgress,help:r.game.help.message,
  money:g.sim.money,spent:r.game.stats.get(62),control:m.playerControl,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});
async function start(page:Page){
 // Capture the instant slot 9 is committed. The transition itself is transient
 // and should not resume or write the same record again after title Resume.
 await page.addInitScript(key=>{
  const w=window as any,set=Storage.prototype.setItem;
  w.doorWrites=[];
  Storage.prototype.setItem=function(k,v){
   set.call(this,k,v);
   if(k!==key||this!==localStorage)return;
   const d=JSON.parse(v),g=w.__game;
   if(d.quick?.script!=='ENEX')return;
   const p=g.sim.player.position,a=d.savedLocation;
   w.doorWrites.push({state:g.entryExits().state,area:a.area??0,atPlayer:a.x===p.x&&a.y===-p.z&&a.z===p.y});
  };
 },slot);
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(()=>status(page),{timeout:45000}).toMatchObject({area:0,ready:true,writes:[]});
 await page.evaluate(()=>{(window as any).__game.sim.money=5000;});
}
const enter=(page:Page,name:string)=>page.evaluate(name=>{
 const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
 w.switchEntryExit(name,true);
 // LAs2.ipl in Willowfield. Other branches share the same interior.
 const e=g.entryExits().pool.find((a:any)=>a.area===0&&a.name===name&&a.rect[0]>2300&&a.rect[1]< -1800);
 w.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
},name);
const saved=(page:Page)=>page.evaluate(key=>{
 const d=JSON.parse(localStorage.getItem(key)??'null');
 if(!d)throw Error('Missing activity checkpoint');
 const {area=0,x,y,enexStack=[],campaign,oddJobPending}=d.savedLocation;
 return {quick:d.quick,area,x,y,depth:enexStack.length,odd:!!oddJobPending,version:campaign.version,money:d.money,checksum:d.checksum};
},slot);
async function resume(page:Page,expected:object){
 const record=await saved(page);
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await expect.poll(()=>status(page),{timeout:50000}).toMatchObject({...expected,writes:[]});
 const current=(await status(page))!;
 expect(Math.hypot(current.position.x-record.x,current.position.y-record.y)).toBeLessThan(.55);
 expect(await saved(page)).toEqual(record);
 console.log('resumed',JSON.stringify({record,current}));
}

test('both sides of the Willowfield Cluckin’ Bell door resume, preserving one meal purchase',async({page})=>{
 test.setTimeout(175000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 await enter(page,'FDCHICK');
 const read=()=>status(page);
 const idle={ready:true,state:0,control:true,menu:false,mini:false,faults:[]};
 const inside={...idle,area:9,ped:9,visible:9,stack:['FDCHICK'],kitchens:1,phase:2,cashier:true,shop:'FDCHICK',money:5000,spent:0};
 await expect.poll(read,{timeout:45000}).toMatchObject({...inside,writes:[{state:4,area:9,atPlayer:true}]});
 expect(await saved(page)).toMatchObject({quick,area:9,depth:1,version:1,odd:false,money:5000});
 await resume(page,inside);

 // Only after the door has been restored do we walk up to JFUD's marker.
 await page.evaluate(()=>{
  const g=(window as any).__game,v=g.missionForProfiling().runtime.globals;
  const x=v.getFloat32(2712,true),z=-v.getFloat32(2716,true);
  g.placePlayer(x,g.groundAt(x,z,1003),z);
 });
 await expect.poll(read,{timeout:20000}).toMatchObject({help:'FOOD_H',menu:true,control:false});
 expect(await saved(page)).toMatchObject({quick:{script:'JFUD',silent:true},money:5000});
 await page.locator('.store-accept').tap();
 await expect.poll(read,{timeout:15000}).toMatchObject({money:4998,spent:2});
 await expect.poll(async()=>{
  const current=await read(),back=page.locator('.store-cancel');
  if(current?.menu&&await back.isVisible())await back.tap();
  return current;
 },{timeout:25000,intervals:[1200]}).toMatchObject({control:true,menu:false,money:4998,spent:2});
 await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((a:any)=>a.name==='FDCHICK'&&a.area===9);
  g.placePlayer((e.rect[0]+e.rect[2])/2,e.entranceZ-.95,-(e.rect[1]+e.rect[3])/2);
 });
 const outside={...idle,area:0,ped:0,visible:0,stack:[],kitchens:0,cashier:false,shop:'',money:4998,spent:2};
 await expect.poll(read,{timeout:45000}).toMatchObject({...outside,writes:[{state:4,area:0,atPlayer:true}]});
 const street=await saved(page);
 expect(street).toMatchObject({quick,area:0,depth:0,version:1,odd:false,money:4998});
 expect(Math.hypot(street.x-2397.83,street.y+1895.65)).toBeLessThan(2);
 await resume(page,outside);
 expect(errors).toEqual([]);
});

test('a failed transfer cannot save, and a successful one waits for CJ to clear the return marker',async({page})=>{
 test.setTimeout(110000);
 await installTerrainReplyGate(page,{interiors:[6]});
 await start(page);
 const read=()=>status(page);
 const request=async()=>{
  await enter(page,'AMMUN3');
  await expect.poll(read,{timeout:30000}).toMatchObject({loading:true,area:0,ped:0,held:1,writes:[]});
  expect(await page.evaluate(key=>localStorage.getItem(key),slot)).toBeNull();
 };
 await request();
 await page.evaluate(()=>(window as any).terrainReplyGate.release('Simulated entrance failure'));
 await expect.poll(read,{timeout:15000}).toMatchObject({area:0,visible:0,ped:0,stack:[],ready:true,held:0});
 // Cancellation also leaves the manager in phase 3. Moving out must not save it.
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.placePlayer(2400.5,g.groundAt(2400.5,1978.48,15),1978.48);
 });
 await expect.poll(read,{timeout:15000}).toMatchObject({ready:true,state:0,writes:[]});
 await request();
 await page.evaluate(()=>(window as any).terrainReplyGate.release());
 // gen_int5.ipl puts CJ 0.90 m from the centre of a 2.6943 m deep marker.
 await expect.poll(read,{timeout:30000}).toMatchObject({ready:true,state:3,area:6,ped:6,stack:['AMMUN3'],writes:[]});
 expect(await page.evaluate(key=>localStorage.getItem(key),slot)).toBeNull();
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.placePlayer(296.92,g.groundAt(296.92,109.9,1003),109.9);
 });
 await expect.poll(read,{timeout:15000}).toMatchObject({ready:true,state:0,writes:[{state:4,area:6,atPlayer:true}],faults:[]});
 const record=await saved(page);
 expect(record).toMatchObject({quick,area:6,depth:1,odd:false,money:5000});
 expect(Math.hypot(record.x-296.92,record.y+109.9)).toBeLessThan(.3);
 console.log('clear of marker',JSON.stringify({record,current:await read()}));
});
