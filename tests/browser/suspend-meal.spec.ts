import {expect,test,type Page} from '@playwright/test';
import {suspend} from './suspendCampaign';
import {doorCheckpoint,resumeRecord} from './doorCheckpoint';
import {endStoryMission} from './freeRoam';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});

const status=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),v=r.globals,staff=r.active.filter((a:any)=>a.thread.name==='JFUD');
 const p=r.world.pedPosition(1),dx=p.x-v.getFloat32(2712,true),dy=p.y-v.getFloat32(2716,true);
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:s.player.grounded&&!s.entryExits.loading&&!s.fadeAlpha&&!s.terrainHold,
  shop:r.game.shopping.shopLoaded,phase:v.getInt32(40184,true),staff:staff.length,ip:staff[0]?.thread.ip,
  cashier:!!m.peds.entity(v.getInt32(40128,true)),preview:r.game.objects.exists(v.getInt32(40148,true)),
  menu:r.game.menus.inUse.some(Boolean),mini:r.game.miniGameInProgress,help:r.game.help.message,control:m.playerControl,
  money:g.sim.money,spent:r.game.stats.get(62),position:p,clear:Math.max(Math.abs(dx),Math.abs(dy))>1.35,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

const counter=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,v=g.missionForProfiling().runtime.globals;
 const x=v.getFloat32(2712,true),z=-v.getFloat32(2716,true);
 // Stage a clear queue. Placing CJ on a random customer can leave
 // unrelated cash drops in the path of this receipt check.
 g.pedestrians().clearPedsInArea({x,z},4);
 g.placePlayer(x,g.groundAt(x,z,1003),z);
});

test('suspending after Back at Cluckin’ Bell retains one paid meal and restores a working cashier',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const read=()=>status(page);
 await expect.poll(read,{timeout:30000}).toMatchObject({area:0,ready:true});
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.sim.money=5000;
  w.switchEntryExit('FDCHICK',true);
  const d=g.entryExits().pool.find((e:any)=>e.name==='FDCHICK'&&e.area===0&&e.rect[0]>2300&&e.rect[1]< -1800);
  w.setPedCoordinates(1,(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2,d.entranceZ-1);
 });
 const room={area:9,stack:['FDCHICK'],shop:'FDCHICK',staff:1,cashier:true,faults:[]};
 const idle={...room,phase:2,ready:true,control:true,menu:false,preview:false};
 const order={...room,phase:4,help:'FOOD_H',menu:true,control:false,mini:true,preview:true};
 const paid={money:4998,spent:2};
 const backOut=()=>expect.poll(async()=>{
  const current=await read(),back=page.locator('.store-cancel');
  if(current?.menu&&await back.isVisible())await back.tap({timeout:3000});
  return current;
 },{timeout:25000,intervals:[1200]}).toMatchObject({...idle,...paid,mini:true});
 await expect.poll(read,{timeout:45000}).toMatchObject({...idle,mini:false,money:5000,spent:0});
 await doorCheckpoint(page,'FDCHICK');
 await counter(page);
 await expect.poll(read,{timeout:20000}).toMatchObject({...order,money:5000,spent:0});
 const before=await resumeRecord(page);
 expect(JSON.parse(before??'null')).toMatchObject({quick:{script:'JFUD',kind:2,silent:true},money:5000});
 expect(await suspend(page)===before).toBe(true);
 await page.getByRole('button',{name:'Resume game',exact:true}).tap();
 await page.locator('.store-accept').tap();
 await expect.poll(read,{timeout:20000}).toMatchObject({...paid,control:false,mini:true});
 expect(await suspend(page)===before).toBe(true);
 await page.getByRole('button',{name:'Resume game',exact:true}).tap();
 await backOut();
 // Back gives CJ control at web JFUD +11547. Walk clear of the 1 m
 // trigger at +12108 and wait for the main loop, still inside the shop.
 await page.keyboard.down('KeyS');
 try{await expect.poll(read,{timeout:6000,intervals:[50]}).toMatchObject({clear:true});}
 finally{await page.keyboard.up('KeyS');}
 await expect.poll(read,{timeout:15000}).toMatchObject({...idle,...paid,mini:true,ip:578,clear:true});
 const current=await read(),record=await suspend(page),data=JSON.parse(record??'null');
 console.log('after Back',JSON.stringify({current,quick:data?.quick,money:data?.money}));
 expect(data?.quick).toMatchObject({script:'SUSPEND',kind:2,silent:true});
 expect(data.money).toBe(4998);
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await expect.poll(read,{timeout:45000}).toMatchObject({...idle,...paid,mini:false,clear:true});
 console.log('meal restored',JSON.stringify(await read()));
 expect(await resumeRecord(page)===record).toBe(true);
 await counter(page);
 await expect.poll(read,{timeout:20000}).toMatchObject({...order,...paid});
 expect(JSON.parse((await resumeRecord(page))??'null')).toMatchObject({quick:{script:'JFUD'},money:4998});
 await backOut();
 expect(errors).toEqual([]);
});
