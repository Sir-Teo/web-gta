import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {boardStreetRecruits} from './seatedGroup';

function setCharMoney(page:Page,handle:number,amount:number){
 return page.evaluate(({handle,amount})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  // 03FE SET_CHAR_MONEY 0@ 1@, followed by TERMINATE_THIS_SCRIPT.
  const space=new Uint8Array([0xfe,0x03,3,0,0,3,1,0,0x4e,0]);
  const {thread}=m.runtime.start(0,[],{space});
  thread.locals.setInt32(0,handle,true);
  thread.locals.setInt32(4,amount,true);
  thread.run(g.gameTimeMs(),100,1);
  const p=m.peds.entity(handle);
  return [p.money,p.moneyByScript];
 },{handle,amount});
}

test('a script ped drops the knife, stowed pistol and seated cash assignment once after exit',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const h=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:p.x+8,y:-p.z,z:p.y}) as number;
 });
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.view.hasHitSpheres&&!p.collisionWait;
 },h,{timeout:45000});
 const armed=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.givePedWeapon(h,22,7);
  w.setPedCurrentWeapon(h,0);
  w.givePedWeapon(h,30,23);
  w.givePedWeapon(h,32,2);
  w.removeWeaponFromPed(h,30);
  return [w.pedWeaponAmmo(h,22),w.pedHasWeapon(h,30),w.pedWeaponAmmo(h,32),w.pedActiveWeapon(h).type];
 },h);
 expect(armed).toEqual([7,false,2,32]);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.weapon?.info.type===32,h);
 // Spend the Tec-9 rounds through TASK_SHOOT_AT_COORD, so the stowed slot must reflect live ammo.
 await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),q=m.peds.positionOf(h);
  m.runtime.world.givePedScriptedTask(h,{kind:'shootAtCoord',x:q.x+6,y:q.y,z:q.z+2,time:10000},0x0668);
 },h);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(h,32)===0,h,{timeout:15000});
 const carried=await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.clearPedTasksImmediately(h);
  w.givePedWeapon(h,4,1);
  return {onFoot:w.pedIsOnFoot(h),active:w.pedActiveWeapon(h).type,pistol:w.pedWeaponAmmo(h,22),
   tec9:w.pedWeaponInSlot(h,4),ak:w.pedHasWeapon(h,30)};
 },h);
 expect(carried).toMatchObject({onFoot:true,active:4,pistol:7,tec9:{type:32,ammo:0},ak:false});
 expect(await setCharMoney(page,h,-32768)).toEqual([32768,true]);
 // A scripted warp replaces the body twice. Keep the inventory and both
 // death flags, then let the script re-enable weapon drops from the seat.
 const car=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  w.setPedFlag(h,'doesntDropWeaponsWhenDead',true);
  w.setPedDeathWeaponsPersist(h,true);
  return m.vehicles.create(492,{x:p.x+15,y:-p.z,z:p.y+1},0) as number;
 },h);
 await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car);
 await page.evaluate(({h,car})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(h,car),{h,car});
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.rider,h);
 const seated=await page.evaluate(h=>{
  const rider=(window as any).__game.missionForProfiling().peds.entity(h);
  return [rider.doesntDropWeaponsWhenDead,rider.deathPickupsPersist,rider.money,rider.moneyByScript];
 },h);
 expect(seated).toEqual([true,true,32768,true]);
 expect(await setCharMoney(page,h,65546)).toEqual([10,true]);
 await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  m.runtime.world.setPedFlag(h,'doesntDropWeaponsWhenDead',false);
  m.runtime.world.warpPedFromCarToCoord(h,p.x+8,-p.z,p.y);
 },h);
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p&&!p.rider&&p.view.hasHitSpheres&&!p.collisionWait;
 },h);
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,crowd=g.pedestrians(),p=g.missionForProfiling().peds.entity(h);
  const {x,z}=p.body.translation(),original=crowd.onDropWeapon,drops:{weapon:number;rounds:number;persist:boolean}[]=[];
  const wallet=[p.money,p.moneyByScript],money=crowd.onDropMoney,cash:number[]=[];
  crowd.onDropMoney=(at:{x:number;z:number},amount:number)=>{
   if(Math.hypot(at.x-x,at.z-z)<2)cash.push(amount);
   money.call(crowd,at,amount);
  };
  // Observe before the pickup manager can merge duplicate requests.
  crowd.onDropWeapon=(at:{x:number;y:number;z:number},weapon:number,rounds:number,persist:boolean)=>{
   if(Math.hypot(at.x-x,at.z-z)<2)drops.push({weapon,rounds,persist});
   original?.call(crowd,at,weapon,rounds,persist);
  };
  try{
   crowd.damageCollider(p.collider.handle,1000,{x:0,z:1},'bullet',{weapon:22,piece:3,byPlayer:true});
   const until=g.gameTimeMs()+500;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   const wads=g.moneyDrops().snapshot().filter(({position:q}:any)=>Math.hypot(q.x-x,q.z-z)<3);
   return {dead:p.health<=0,wallet,cash,remaining:p.money,wads,drops:drops.sort((a,b)=>a.weapon-b.weapon)};
  }finally{crowd.onDropWeapon=original;crowd.onDropMoney=money;}
 },h);
 expect(result.dead).toBe(true);
 expect(result.wallet).toEqual([10,true]);
 expect(result.cash).toEqual([10]);
 expect(result.remaining).toBe(0);
 // CreateSomeMoney adds an independent zero to three dollars to each wad.
 expect(result.wads).toHaveLength(1);
 expect(result.wads[0].value).toBeGreaterThanOrEqual(10);
 expect(result.wads[0].value).toBeLessThanOrEqual(13);
 expect(result.drops).toEqual([{weapon:4,rounds:0,persist:true},{weapon:22,rounds:7,persist:true}]);
 expect(errors).toEqual([]);
});

test('street recruits keep separate death pickup instructions given while seated',async({page})=>{
 test.setTimeout(90000);
 const {boarded,handles}=await boardStreetRecruits(page);
 expect(await setCharMoney(page,boarded.front,-32768)).toEqual([32768,true]);
 expect(await setCharMoney(page,boarded.rear,9)).toEqual([9,true]);
 await page.evaluate(({front,rear})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedFlag(front,'doesntDropWeaponsWhenDead',true);
  w.setPedDeathWeaponsPersist(rear,true);
  g.carEntry().abandon();
 },boarded);
 await page.waitForFunction(handles=>handles.every(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p&&!p.rider&&p.view.hasHitSpheres;
 }),handles,{timeout:12000});
 const result=await page.evaluate(async handles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const actors=handles.map(h=>m.peds.entity(h)),original=crowd.onDropWeapon;
  const money=crowd.onDropMoney,cash:number[]=[],wallets=actors.map(p=>[p.money,p.moneyByScript]);
  crowd.onDropMoney=(at:unknown,amount:number)=>{cash.push(amount);money.call(crowd,at,amount);};
  const drops:{weapon:number;rounds:number;persist:boolean}[]=[];
  crowd.onDropWeapon=(at:unknown,weapon:number,rounds:number,persist:boolean)=>{
   drops.push({weapon,rounds,persist});
   original?.call(crowd,at,weapon,rounds,persist);
  };
  try{
   handles.forEach((h,i)=>{
    w.removeAllPedWeapons(h);
    w.givePedWeapon(h,22,6+i);
    w.setPedHealth(h,0);
   });
   const until=g.gameTimeMs()+500;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   return {dead:actors.map(p=>p.health<=0),drops,wallets,cash};
  }finally{crowd.onDropWeapon=original;crowd.onDropMoney=money;}
 },handles);
 expect(result.dead).toEqual([true,true]);
 expect(result.wallets).toEqual([[32768,true],[9,true]]);
 expect(result.cash).toEqual([32768]);
 expect(result.drops).toEqual([{weapon:22,rounds:7,persist:true}]);
});
