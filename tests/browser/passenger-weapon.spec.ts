import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const {name,smg,allowed,choose,empty=false,exit,replace=false} of [
 {name:'loaded Tec-9',smg:32,allowed:true,choose:false},
 {name:'loaded Micro Uzi',smg:28,allowed:true,choose:false},
 {name:'loaded SMG and a scripted pistol choice',smg:29,allowed:true,choose:true},
 {name:'replacement AK-47 in the saved M4 slot',smg:29,allowed:true,choose:true,replace:true},
 {name:'drive-bys disabled',smg:32,allowed:false,choose:false},
 {name:'drive-bys disabled with a scripted pistol choice',smg:29,allowed:false,choose:true},
 {name:'empty Tec-9',smg:32,allowed:true,choose:false,empty:true},
 {name:'warp restores the saved rifle',smg:32,allowed:true,choose:true,exit:'warp'},
 {name:'immediate clear restores the saved rifle',smg:28,allowed:true,choose:true,exit:'clear'},
 {name:'warp without a saved weapon',smg:32,allowed:false,choose:true,exit:'warp'},
 {name:'immediate clear without a saved weapon',smg:28,allowed:false,choose:true,exit:'clear'},
])test('CJ passenger weapon • '+name,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async({smg,allowed,choose,empty,exit,replace})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),inv=g.weapons().inventory;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const car=m.vehicles.entity(vehicle),driver=m.peds.createInCar(4,'MALE01',vehicle,'driver');
  await entry.clips.load(car.animGroup);
  const until=g.gameTimeMs()+5000;
  while(!m.peds.settledFor(driver)&&g.gameTimeMs()<until)await frame();
  if(!m.peds.entity(driver))throw Error('Missing mission driver');
  // SET_PLAYER_CAN_DO_DRIVE_BY writes this flag directly.
  m.runtime.game.playerInfo.canDoDriveBy=allowed;
  w.givePedWeapon(1,22,45);
  w.givePedWeapon(1,smg,60);
  if(empty)w.setPedAmmo(1,smg,0);
  w.givePedWeapon(1,31,120);
  w.setPedCurrentWeapon(1,31);
  const active=()=>{
   const script=w.pedActiveWeapon(1).type;
   if(script!==inv.selected)throw Error('Script and inventory weapon disagree');
   return script;
  };
  const rounds=()=>[22,smg,replace?30:31].map(id=>w.pedWeaponAmmo(1,id));
  const shots=inv.shots,origin={...g.sim.player.position};
  if(active()!==31||!inv.owned.has(smg)||w.pedWeaponAmmo(1,22)<=0||w.pedWeaponAmmo(1,31)<=0||
   (empty?w.pedWeaponAmmo(1,smg)!==0:w.pedWeaponAmmo(1,smg)<=0))
   throw Error('Unexpected starting loadout');
  w.warpPedIntoCarAsPassenger(1,vehicle,0);
  const immediate=active(),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<300)await frame();
  const seated=active();
  if(replace){
   w.givePedWeapon(1,30,45);
   if(inv.owned.has(31)||inv.inSlot(inv.slotOf(31))!==30||active()!==smg)throw Error('Rifle slot was not replaced in the car');
  }
  const ammo=rounds();
  if(choose)w.setPedCurrentWeapon(1,22);
  const commanded=active();
  await frame();
  const held=active();
  if(w.pedInPassengerSeat(vehicle,0)!==1||!w.pedIsSittingInCar(1,vehicle))throw Error('CJ did not board');
  g.weaponCheck=(async()=>{
   if(exit==='warp')w.warpPedFromCarToCoord(1,origin.x,-origin.z,origin.y+.05);
   if(exit==='clear')w.clearPedTasksImmediately(1);
   const atCommand=exit?active():undefined;
   if(exit&&(w.pedVehicle(1)!=null||!g.sim.playerCollider.isEnabled()))throw Error('CJ is still in the car');
   const until=g.gameTimeMs()+5000;
   let first,retained=true,shot=false;
   const exiting=new Set<number>();
   while(g.gameTimeMs()<until){
    await frame();
    shot||=w.pedIsShooting(1);
    const state=entry.snapshot();
    if(state.phase==='getOut'||state.phase==='closeOutside'){
     first??={weapon:active(),phase:state.phase,clip:g.render().nativeCharacter.snapshot().vehicleClip};
     retained&&=w.pedInPassengerSeat(vehicle,0)===1&&!g.sim.playerCollider.isEnabled();
     exiting.add(active());
    }
    if(w.pedVehicle(1)==null&&!entry.active)break;
   }
   const release=active();
   const end=g.gameTimeMs()+250;
   while(g.gameTimeMs()<end)await frame();
   return {immediate,seated,commanded,held,atCommand,first,retained,exiting:[...exiting],release,final:active(),
    free:w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled()&&w.vehicleDriver(vehicle)===driver,
    noShots:!shot&&inv.shots===shots,ammo,after:rounds()};
  })();
 },{smg,allowed,choose,empty,exit,replace});
 if(!exit)await page.keyboard.press('KeyF');
 const result=await page.evaluate(()=>(window as any).__game.weaponCheck);
 console.log(name,JSON.stringify(result));
 const inside=allowed&&!empty?smg:31,after=replace?30:choose&&!allowed?22:31;
 expect(result).toMatchObject({immediate:inside,seated:inside,commanded:inside,held:inside,retained:true,
  release:after,final:after,free:true,noShots:true});
 if(exit){
  expect(result.exiting).toEqual([]);
  if(allowed)expect(result.atCommand).toBe(31);
 }else expect(result).toMatchObject({first:{weapon:after,phase:'getOut',clip:'car_getout_rhs'},exiting:[after]});
 expect(result.after).toEqual(result.ammo);
});
