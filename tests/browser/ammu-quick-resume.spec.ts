import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {doorCheckpoint,resumeRecord} from './doorCheckpoint';

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),named=(name:string)=>r.active.filter((a:any)=>a.thread.name===name);
 const shop=named('AMUNAT'),clerk=r.globals.getInt32(38160,true);
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:s.player.grounded&&!s.terrainHold&&!s.fadeAlpha&&!s.entryExits.loading,
  range:named('SHRANGE').length,launcher:named('INTMAN')[0]?.thread.locals.getInt32(0,true),launcherIP:named('INTMAN')[0]?.thread.ip,
  shops:shop.length,phase:r.globals.getInt32(38316,true),
  ip:shop[0]?.thread.ip,clerk:!!clerk&&m.peds.exists(clerk),menu:r.game.menus.inUse.some(Boolean),mini:r.game.miniGameInProgress,
  loaded:r.game.shopping.shopLoaded,control:m.playerControl,money:g.sim.money,weapon:s.weapons?.id,position:r.world.pedPosition(1),
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});
const saved=(page:Page)=>page.evaluate(()=>{
 const data=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null');
 if(data)return {quick:data.quick.script,kind:data.quick.kind,money:data.money,area:data.savedLocation.area,thread:data.savedLocation.campaign.threads.some((t:any)=>t.name==='AMUNAT')};
});
const counter=(page:Page,offset=0)=>page.evaluate(offset=>{
 const g=(window as any).__game,p=g.state().player.position,globals=g.missionForProfiling().runtime.globals;
 const x=globals.getFloat32(2712,true)+offset,z=-globals.getFloat32(2716,true);
 g.placePlayer(x,g.groundAt(x,z,p.y+1.5)??p.y,z);
},offset);
async function tap(page:Page,key:string){
 await page.keyboard.down(key);
 try{await page.waitForTimeout(150);}finally{await page.keyboard.up(key);}
 await page.waitForTimeout(1500);
}

async function backOut(page:Page){
 for(let n=0;n<4&&(await read(page))!.mini;n++)await tap(page,'KeyF');
 await expect.poll(()=>read(page)).toMatchObject({mini:false,control:true,menu:false});
}
for(const [shop,delay] of [['AMMUN1',false],['AMMUN3',false],['AMMUN3',true]] as const)test(shop==='AMMUN1'
 ?'Ammu-Nation does not save over a running shooting range mission'
 :'Resume restarts the Ammu-Nation counter, accepts a purchase and releases the interior'+(delay?' with delayed shopping.dat':''),async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250));});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({area:0,ready:true});
 await page.evaluate(shop=>{
  const g=(window as any).__game,door=g.entryExits().pool.find((e:any)=>e.name===shop&&e.area===0&&e.rect[1]< -1000);
  g.sim.money=5000;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
 },shop);
 // MAIN SHOOT starts SHRANGE in AMMUN1. AMMUN3 is outside all four range triggers.
 await expect.poll(()=>read(page),{timeout:45000}).toMatchObject({ready:true,stack:[shop],shops:1,phase:2,clerk:true,range:shop==='AMMUN1'?1:0});
 const area=(await read(page))!.area;
 expect(area).toBeGreaterThan(0);
 // The AMMUN3 spawn is still inside the return marker. The save only
 // happens when CJ walks clear and the manager goes from phase 3 to 4.
 if(shop==='AMMUN3'){
  expect(await page.evaluate(()=>(window as any).__game.entryExits().state)).toBe(3);
  expect(await resumeRecord(page)).toBeNull();
  await page.keyboard.down('KeyW');
  try{await page.waitForFunction(()=>(window as any).__game.entryExits().state===0,undefined,{timeout:5000});}
  finally{await page.keyboard.up('KeyW');}
 }
 const entrance=await doorCheckpoint(page,shop);
 if(shop==='AMMUN3'&&!delay){
  const {x,y}=JSON.parse(entrance).savedLocation;
  await page.reload();
  await page.locator('#title-resume').click({timeout:45000});
  await expect.poll(()=>read(page),{timeout:45000}).toMatchObject({area,stack:[shop],ready:true,shops:1,phase:2,
   clerk:true,range:0,control:true,loaded:shop,money:5000,menu:false,mini:false,faults:[]});
  const resumed=await read(page);
  console.log('resumed at entrance',JSON.stringify(resumed));
  // A short final stride can carry CJ forward after the saved position
  // is restored and before the clerk and shop are ready.
  expect(Math.hypot(resumed!.position.x-x,resumed!.position.y-y)).toBeLessThan(.5);
  expect(await resumeRecord(page)===entrance).toBe(true);
 }
 await counter(page);
 const open={area,stack:[shop],loaded:shop,launcher:1,shops:1,clerk:true,menu:true,mini:true,money:5000,faults:[]};
 await expect.poll(()=>read(page),{timeout:20000}).toMatchObject(open);
 console.log('first counter',JSON.stringify(await read(page)));
 if(shop==='AMMUN1'){
  expect((await read(page))!.range).toBe(1);
  expect(await resumeRecord(page)===entrance).toBe(true);
  expect(errors).toEqual([]);
  return;
 }
 expect(await saved(page)).toEqual({quick:'AMUNAT',kind:2,money:5000,area,thread:false});
 await page.reload();
 await expect(page.locator('#title-resume')).toBeVisible({timeout:45000});
 let release!:()=>void,requests=0;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 if(delay)await page.route('**/shopping.dat',async route=>{requests++;await gate;await route.continue();});
 try{
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
  if(delay){
   await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({area,stack:[shop],launcherIP:155115,shops:0,menu:false,money:5000});
   console.log('pending GET_LOADED_SHOP',JSON.stringify(await read(page)));
   expect(requests).toBe(1);
  }
 }finally{release();}
 // The saved CJ is still at the marker. INTMAN must start exactly one new
 // AMUNAT to run the stopped-on-foot check and reopen the actual shop.
 await expect.poll(()=>read(page),{timeout:45000}).toMatchObject(open);
 console.log('resumed counter',JSON.stringify(await read(page)));
 for(let n=0;n<6&&(await read(page))!.money===5000;n++)await tap(page,'ShiftLeft');
 expect(await read(page)).toMatchObject({money:4800,weapon:22,shops:1,clerk:true,faults:[]});
 await backOut(page);
 // The checkpoint precedes the transaction. Going back to the marker
 // should save the new balance, including after the delayed reload.
 await counter(page,2);
 await expect.poll(()=>read(page)).toMatchObject({phase:2,clerk:true});
 await counter(page);
 await expect.poll(()=>read(page),{timeout:20000}).toMatchObject({...open,money:4800});
 expect(await saved(page)).toEqual({quick:'AMUNAT',kind:2,money:4800,area,thread:false});
 await backOut(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,door=g.entryExits().pool.find((e:any)=>e.name==='AMMUN3'&&e.area!==0);
  g.placePlayer((door.rect[0]+door.rect[2])/2,door.entranceZ-.95,-(door.rect[1]+door.rect[3])/2);
 });
 await expect.poll(()=>read(page),{timeout:45000}).toMatchObject({area:0,stack:[],ready:true,launcher:0,shops:0,
  clerk:false,phase:0,loaded:'',mini:false,menu:false,control:true,money:4800,faults:[]});
 console.log('street',JSON.stringify(await read(page)));
 expect(errors).toEqual([]);
});
