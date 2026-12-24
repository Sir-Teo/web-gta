import {expect,type Page,type TestInfo} from '@playwright/test';
import {startAtPine} from './angelPine';

export async function importClub(page:Page,info:TestInfo,checkFunds=false){
 await startAtPine(page,13);
 await page.evaluate(async checkFunds=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,2);g.sim.money=checkFunds?27999:100000;g.sim.weekDay=4;
  // STEAL4 unlocks imports, enables CRANE2 on success, then clears the demonstration flags. Let MAIN create
  // the board, initialise the lists and handle the entire transaction.
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.from([...bytes.slice(1789832,1789854),...bytes.slice(1795426,1795433),...bytes.slice(1795498,1795540),0x4e,0])});
 },checkFunds);
 const visit=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1574,133.9,2.6));
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,at=(n:number)=>r.globals.getInt32(n,true);
  const t=r.active.find(({thread}:any)=>thread.name==='IMPEXPM')?.thread,l=(n:number)=>t?.locals.getInt32(n*4,true);
  const car=at(4472),board=l(27),menus=r.game.menus;
  return {car,brief:r.game.messages.briefs[0]?.key,state:l(16),selectLatch:l(1),backLatch:l(0),board,object:r.game.objects.exists(board)&&r.game.objects.at(board).model,
   control:m.playerControl,prompt:r.game.help.message,money:g.sim.money,stat:r.game.stats.get(214),
   selected:menus.menus[menus.currentMenuInUse]?.selectedRow,cost:at(4476),
   delivery:m.vehicles.entity(car)&&{model:w.vehicleModel(car),...w.vehiclePosition(car)},
   menu:[...document.querySelectorAll('.script-menu-text')].map(n=>n.textContent),failed:m.gaveUp,skipped:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 const tap=(code:string)=>page.locator('[data-code="'+code+'"]:visible').tap({timeout:10000});
 const ready=()=>expect.poll(read,{timeout:15000}).toMatchObject({prompt:'IE18',control:true,object:'NF_BLACKBOARD'});
 const days=async()=>{
  await tap('KeyF');
  await expect.poll(read).toMatchObject({prompt:'IE20',backLatch:0,selectLatch:0,selected:3,
   menu:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']});
 };
 await visit();await ready();
 const {board}=await read();
 await days();
 await page.screenshot({path:info.outputPath('days.png')});
 await tap('MenuSelect');
 if(checkFunds){
  await expect.poll(read).toMatchObject({prompt:'IE21',selectLatch:0,money:27999,stat:0,menu:['Wednesday','Cost','Club','$28000']});
  await tap('MenuSelect');
  await expect.poll(read).toMatchObject({brief:'IE07',prompt:'IE20',selectLatch:0,money:27999,stat:0,car:0});
  await page.screenshot({path:info.outputPath('insufficient.png')});
  await page.evaluate(()=>{(window as any).__game.sim.money=100000;});
  await tap('MenuSelect');
 }
 await expect.poll(read).toMatchObject({prompt:'IE21',selectLatch:0,money:100000,stat:0,menu:['Wednesday','Cost','Club','$28000']});
 await page.screenshot({path:info.outputPath('models.png')});
 await tap('MenuSelect');
 await expect.poll(read,{timeout:15000}).toMatchObject({state:6,control:false,cost:28000,money:72000,stat:1,
  delivery:{model:589,x:expect.closeTo(-1573.95,1),y:expect.closeTo(61.5,1),z:expect.closeTo(16.99,1)}});
 await page.screenshot({path:info.outputPath('buy.png')});
 await expect.poll(read,{timeout:12000}).toMatchObject({control:true,state:8,money:72000,stat:1});
 return {board,read,visit,ready,days,tap,car:(await read()).car};
}
