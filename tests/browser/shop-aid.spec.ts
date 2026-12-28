import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {resumeRecord} from './doorCheckpoint';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});

const meal={script:'JFUD',door:'FDCHICK',area:9,phase:40184,clerk:40128,flag:352,value:1,help:'FOOD_H',cost:2};
const barber={script:'BARB',door:'BARBERS',area:2,phase:38976,clerk:38924,flag:2704,value:0,help:'BARB_H1',cost:150};

function status(page:Page,shop:typeof meal){
 return page.evaluate(({phase,clerk,flag})=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),v=r.globals;
  return {area:s.lighting.area,shop:r.game.shopping.shopLoaded,phase:v.getInt32(phase,true),
   ready:s.player.grounded&&!s.entryExits.loading&&!s.fadeAlpha&&!s.terrainHold,
   clerk:!!m.peds.entity(v.getInt32(clerk,true)),help:r.game.help.message,
   control:m.playerControl,money:g.sim.money,spent:r.game.stats.get(62),
   gates:[v.getInt32(flag,true),v.getInt32(676,true)],faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },shop);
}

for(const [shop,cash,balance] of [[barber,149,299],[meal,9,19],[meal,10,10]] as const)test(
 shop===barber?'Reece grants $150 after the BARB checkpoint and charges the normal haircut price':
 cash===9?'Cluckin’ Bell grants $10 before the JFUD checkpoint and charges the normal $2 price'
 :'Cluckin’ Bell offers no aid at exactly $10',async({page})=>{
 test.setTimeout(120000);
 const read=()=>status(page,shop);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(read,{timeout:30000}).toMatchObject({area:0,ready:true});
 await page.evaluate(({cash,door})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.sim.money=cash;
  w.switchEntryExit(door,true);
  const d=g.entryExits().pool.find((e:any)=>e.name===door&&e.area===0&&(door==='BARBERS'||e.rect[0]>2300&&e.rect[1]< -1800));
  w.setPedCoordinates(1,(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2,d.entranceZ-1);
 },{cash,door:shop.door});
 const room={area:shop.area,shop:shop.door,clerk:true};
 await expect.poll(read,{timeout:45000}).toMatchObject({...room,phase:2,ready:true,money:cash});
 // Set the two story gates, then enter the clerk's actual trigger.
 await page.evaluate(({flag,value})=>{
  const g=(window as any).__game,v=g.missionForProfiling().runtime.globals;
  v.setInt32(flag,value,true);v.setInt32(676,1,true);
  const x=v.getFloat32(2712,true),z=-v.getFloat32(2716,true);
  g.placePlayer(x,g.groundAt(x,z,1003),z);
 },shop);
 const order={...room,help:shop.help,control:false};
 await expect.poll(read,{timeout:25000}).toMatchObject(order);
 const opened=await read(),record=JSON.parse((await resumeRecord(page))??'null');
 console.log(shop.script,'aid',JSON.stringify({opened,quick:record?.quick,money:record?.money}));
 expect(opened).toMatchObject({gates:[shop.value,1],money:balance,spent:0,faults:[]});
 // JFUD awards before saving. BARB grants aid after the seated animation
 // starts, so resuming its pre-order record must apply the award again.
 expect(record).toMatchObject({quick:{script:shop.script,kind:2,silent:true},money:shop===meal?balance:cash});
 if(balance!==cash){
  await page.reload();
  await page.locator('#title-resume').click({timeout:45000});
  await expect.poll(read,{timeout:45000}).toMatchObject({...order,money:balance,spent:0,faults:[]});
  console.log(shop.script,'resumed',JSON.stringify(await read()));
 }
 const accept=()=>page.locator('.store-accept').tap({timeout:10000});
 if(shop===barber){
  await page.locator('.script-menu-text').filter({hasText:/^Afro$/i}).tap({timeout:10000});
  await accept();
  await expect.poll(read,{timeout:15000}).toMatchObject({help:'BARB_H2',money:balance});
 }
 await accept();
 await expect.poll(read,{timeout:20000}).toMatchObject({money:balance-shop.cost,spent:shop.cost,faults:[]});
 console.log(shop.script,'purchase',JSON.stringify(await read()));
 expect(errors).toEqual([]);
});
