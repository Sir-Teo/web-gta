import {test,expect} from '@playwright/test';
import {saveAtDisc,play} from './angelPine';
import {importClub} from './importClub';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

for(const owned of [true,false]){
 test('Easter Basin saves '+(owned?'a paid Club still on the ship':'the import count after releasing the Club'),async({page},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const {board,car,read,visit,ready,days,tap}=await importClub(page,info,!owned);
  const disc=await page.evaluate(({car,owned})=>{
   const m=(window as any).__game.missionForProfiling(),r=m.runtime;
   const pickup=r.game.pickups.at(r.globals.getInt32(3512,true));
   // Keep the berth in range for the first case. The exit cleanup at PC MAIN
   // 129625 can release the vehicle before CJ reaches a distant save disc.
   if(owned){
    r.world.setVehicleHealth(car,736);
    m.collectScriptPickup(pickup.handle);
   }else r.world.markVehicleNoLongerNeeded(car);
   return pickup.position;
  },{car,owned});
  if(owned){
   const menu=page.getByRole('dialog',{name:'Save game'});
   await menu.getByRole('button',{name:'Save checkpoint'}).tap({timeout:15000});
   await expect(menu).toBeHidden();
  }else await saveAtDisc(page,disc);
  const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign.vehicles.rows.find(
   (row:{handle:number})=>row.handle===id),car);
  console.log('saved delivery',saved);
  if(owned)expect(saved).toMatchObject({model:589,health:736,colours:{primary:11,secondary:0}});
  else expect(saved).toBeUndefined();
  for(const legacy of [false,true]){
   if(legacy)await page.evaluate(()=>{
    const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!);
    delete slot.savedLocation.campaign.objects;
    delete slot.savedLocation.campaign.vehicles;
    localStorage.setItem(key,JSON.stringify(slot));
   });
   await page.reload();await play(page);
   // Let MAIN leave its previous menu state before returning.
   await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-2039.78,-2529.1,30.65));
   await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(
    ({thread:t}:any)=>t.name==='IMPEXPM'&&t.ip===120935));
   await visit();await ready();
   if(!legacy)expect((await read()).board).toBe(board);
   if(owned&&!legacy){
    await expect.poll(read,{timeout:15000}).toMatchObject({delivery:{model:589,
     x:expect.closeTo(-1573.95,1),y:expect.closeTo(61.5,1),z:expect.closeTo(16.99,1)}});
    const restored=await page.evaluate(()=>{
     const r=(window as any).__game.missionForProfiling().runtime,id=r.globals.getInt32(4472,true);
     return {health:r.world.vehicleHealth(id),heading:r.world.vehicleHeading(id),...r.world.vehicleColours(id)};
    });
    expect(restored).toMatchObject({health:736,heading:expect.closeTo(saved.heading,1),primary:11,secondary:0});
   }else expect((await read()).delivery).toBeUndefined();
   await days();await tap('MenuBack');
   await expect(page.locator('.script-menus')).toBeHidden();
   await expect.poll(read).toMatchObject({control:true,money:72000,stat:1,failed:[],skipped:[],faults:[]});
  }
  expect(errors).toEqual([]);
 });
}
