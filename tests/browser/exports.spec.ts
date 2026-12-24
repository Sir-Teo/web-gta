import {test,expect} from '@playwright/test';
import {play,saveAtDisc} from './angelPine';
import {startExports} from './easterBasin';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('Easter Basin export lists pay for deliveries and unlock imports',async({page},info)=>{
 test.setTimeout(400000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await startExports(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,at=(n:number)=>r.globals.getInt32(n,true);
  const t=r.active.find(({thread}:any)=>thread.name==='IMPEXPM')?.thread,l=(n:number)=>t?.locals.getInt32(n*4,true);
  const arr=(offset:number,n=10)=>Array.from({length:n},(_,i)=>at(offset+4*i));
  const menus=r.game.menus;
  return {state:l(16),cash:l(29),help:r.game.help.message,back:l(0),select:l(1),selected:menus.menus[menus.currentMenuInUse]?.selectedRow,
   menu:[...document.querySelectorAll('.script-menu-text')].map(n=>n.textContent),stock:arr(4280,6),
   money:g.sim.money,count:r.game.stats.get(213),progress:r.game.stats.get(0),page:at(4196),done:at(4736),models:arr(4200),flags:arr(4240),imports:arr(4304,42),
   control:m.playerControl,hold:g.state().terrainHold,failed:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 await expect.poll(read,{timeout:15000}).toMatchObject({control:true,hold:false,models:[402,405,411,483,445,470,468,409,533,534]});
 // PC MAIN 130813..131081 and Android 142664 onward, with monetary
 // values from the matching IDE and handling tables in both builds.
 const lists=[[402,405,411,483,445,470,468,409,533,534],[415,489,439,514,480,535,496,580,475,521],[429,506,508,579,424,536,463,500,477,587]];
 const prices=[35,35,95,26,35,40,10,40,35,30,105,40,19,35,35,19,35,35,19,10,45,105,22,40,15,19,10,25,45,35];
 const specials=[444,555,568,451,539,541],inventory=[589,404,559,589,404,559];
 const initial=await read();
 let money=initial.money;
 for(const [index,model] of lists.flat().entries()){
  const n=index+1;
  const value=await page.evaluate(async model=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const c=w.createCar(model,-1577.94,52.63,16.328);
   await m.vehicles.whenSettled(c);w.setVehicleHeading(c,315);w.warpPedIntoCar(1,c);
   if(model===405)w.setVehicleHealth(c,750);
   return w.getCarModelValue(model);
  },model);
  expect(value).toBe(prices[index]*1000);
  let skippedScene=false;
  const reward=value*(model===405 ? 0.75 : 1)+(n%10===0?[50000,100000,200000][n/10-1]:0);
  await expect.poll(async()=>{
   const s=await read();

   if(s.state===2&&!skippedScene){
    skippedScene=true;
    if([402,468,534,521,587].includes(model))await page.screenshot({path:info.outputPath(model+'.png')});
    await page.keyboard.press('ShiftLeft',{delay:125});
   }
   return s.money>money||s.failed.length>0||s.faults.length>0;
  },{timeout:16500,intervals:[180]}).toBe(true);
  money+=reward;
  inventory.push(model);
  if(n%5===0)inventory.push(specials[n/5-1]);
  const pageIndex=Math.min(2,Math.floor(n/10));
  const expected={count:n,money,progress:initial.progress+Math.floor(n/10),page:pageIndex,models:lists[pageIndex],
   done:n===30?1:0,flags:Array.from({length:10},(_,i)=>Number(i<n-pageIndex*10)),
   imports:[...inventory,...Array(42-inventory.length).fill(-1)],control:true,failed:[],skips:[],faults:[]};
  const end=await read();
  console.log('delivery',n,model,end.cash,end.money);
  expect(end).toMatchObject({...expected,cash:reward});
  if(n%10===0){
   const disc=await page.evaluate(()=>{
    const r=(window as any).__game.missionForProfiling().runtime;
    return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
   });
   await saveAtDisc(page,disc);
   await page.reload();await play(page);
   const saved=await read();
   console.log('restored',saved.count,saved.money,saved.progress);
   expect(saved).toMatchObject(expected);
   await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1574,133.9,2.6));
   await expect.poll(read,{timeout:15000}).toMatchObject({...expected,help:'IE18'});
   await page.screenshot({path:info.outputPath('list-'+n+'.png')});
  }
 }
 // The weekly board reads six rows at a stride of seven slots (PC MAIN 131218).
 const costs=new Map([[589,35],[404,10],[559,35],[444,40],[555,35],[568,15],[451,95],[539,26],[541,105]]);
 lists.flat().forEach((model,i)=>costs.set(model,prices[i]));
 const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 const tap=(code:string)=>page.locator('[data-code="'+code+'"]:visible').tap({timeout:10000});
 await tap('KeyF');
 for(const [d,day] of days.entries()){
  await expect.poll(read).toMatchObject({help:'IE20',back:0,select:0,menu:days});
  if((await read()).selected!==d){
   await page.getByText(day,{exact:true}).tap({timeout:4000});
   await expect.poll(read).toMatchObject({selected:d});
  }
  await tap('MenuSelect');
  const stock=inventory.filter((_,i)=>i%7===d);
  await expect.poll(read).toMatchObject({help:'IE21',select:0,stock,money});
  const {menu}=await read();
  console.log('board',day,stock.join(','),JSON.stringify(menu));
  expect(menu.slice(0,2)).toEqual([day,'Cost']);
  expect(menu.filter(t=>t?.startsWith('$'))).toEqual(stock.map(id=>'$'+costs.get(id)!*800));
  expect(menu).toHaveLength(14);
  if(d===6)await page.screenshot({path:info.outputPath('saturday.png')});
  await tap('MenuBack');
 }
 await expect.poll(read).toMatchObject({help:'IE20',back:0,menu:days});
 await tap('MenuBack');
 await expect.poll(read).toMatchObject({control:true,money,count:30,failed:[],skips:[],faults:[]});
 expect(errors).toEqual([]);
});
