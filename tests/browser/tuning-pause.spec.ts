import {expect,test,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

const shops=[
 {name:'Transfender',garage:'BODLAWN',model:426,x:1042,y:-1019.93,z:31.13,area:1},
 {name:'Loco Low Co',garage:'MODLAST',model:536,x:2645.11,y:-2045.74,z:12.61,area:2},
 {name:'Wheel Arch Angels',garage:'MDS1SFS',model:560,x:-2723.84,y:217.8,z:3.59,area:3},
];

const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),game=r.game,w=r.world,car=g.fleet()?.occupied,id=car&&m.vehicles.handleOf(car);
 return {area:game.currentArea,mini:game.miniGameInProgress,phase:r.globals.getInt32(40328,true),
  sub:r.globals.getInt32(40332,true),car:id,model:car?.modelId,stereo:id&&w.getCurrentCarMod(id,10),
  pos:id&&w.vehiclePosition(id),colours:id&&w.vehicleColours(id),lock:id&&w.vehicleDoorLockStatus(id),driver:id&&w.vehicleDriver(id),
  menu:game.menus.inUse.some(Boolean),money:g.sim.money,control:m.playerControl,fade:s.fadeAlpha,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

for(const shop of shops)test('CARMOD silent resume returns the driver to '+shop.name,async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/Subsystem fault|Could not capture/.test(m.text()))errors.push(m.text());});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:45000});
 await endStoryMission(page);
 // Stage the unlock and a stationary driver. MAIN 60169–60279 observes the
 // real garage door and streams CARMOD1 itself, both before and after load.
 const {x,y,area,model}=shop;
 await page.evaluate(({x,y,z,garage,city})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.game.garages.activate(garage);
  g.sim.money=5000;g.placePlayer(x,z+2,-y);
 },{...shop,city:STAT_CITY_UNLOCKED});
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game;
  return g.fleet()?.upgradeTables()&&g.groundAt(x,-y,z+1.5)!=null&&!g.state().terrainHold;
 },shop,{timeout:45000});
 const handle=await page.evaluate(async({x,y,z,model})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=w.createCar(model,x,y,g.groundAt(x,-y,z+1.5));
  await m.vehicles.whenSettled(id);
  w.addVehicleMod(id,1086);
  w.changeVehicleColour(id,13,4);
  w.warpPedIntoCar(1,id);
  return id;
 },shop);
 const driver={car:handle,model,driver:1,stereo:1086,fade:0,faults:[]};
 const active={...driver,area,mini:true,phase:3,sub:0,control:false,menu:true,
  colours:{primary:13,secondary:4},lock:4,money:5000};
 const wait=(expected:Record<string,unknown>,timeout=8000)=>expect.poll(()=>state(page),{timeout}).toMatchObject(expected);
 await wait(active,30000);
 const saved=await page.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!);
  const cars=d.savedLocation.campaign.vehicles;
  return {quick:d.quick,money:d.money,area:d.savedLocation.area??0,driver:cars.driver,
   row:cars.rows.find((v:any)=>v.handle===cars.driver)};
 });
 // 1835 / 2740 / 3428 execute before CARMOD locks the vehicle and changes area.
 expect(saved).toMatchObject({quick:{kind:2,script:'CARMOD',silent:true},driver:handle,money:5000,area:0,
  row:{model,upgradedStereo:true,lock:1,colours:active.colours}});
 expect(Math.hypot(saved.row.position.x-x,saved.row.position.y-y)).toBeLessThan(1);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await wait(active,45000);
 console.log('reopened',shop.name,JSON.stringify(await state(page)));
 // The script waits for a press, then for release before each change of menu.
 const button=async(key:string,phase:number,sub:number)=>{
  await page.keyboard.down(key);
  try{await wait({phase,sub});}finally{await page.keyboard.up(key);}
 };
 let money=5000;
 if(area===1){
  // The Premier offers colours first. Previewing a primary colour is free.
  await button('ShiftLeft',3,5);
  await wait({phase:4,sub:0,money});
  await button('ShiftLeft',5,0);
  await wait({phase:5,sub:2,money});
  await button('ShiftLeft',5,4);
  money-=150; // CARMOD1 +12144
  await wait({phase:3,sub:0,money,menu:true});
 }
 await button('KeyF',3,1);
 await wait({...driver,area:0,control:true,money,mini:false,menu:false,lock:saved.row.lock,
  colours:area===1?{primary:0,secondary:4}:active.colours},20000);
 const out=await state(page);
 console.log('street',shop.name,JSON.stringify(out));
 expect(Math.hypot(out!.pos.x-x,out!.pos.y-y)).toBeLessThan(1);
 expect(errors).toEqual([]);
});
