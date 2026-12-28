import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function setSkill(page:Page,ped:number,skill:number){
 const opcode=scmOpcode('SET_CHAR_WEAPON_SKILL'),end=scmOpcode('TERMINATE_THIS_SCRIPT');
 const code=[opcode&255,opcode>>8,1,ped&255,(ped>>8)&255,(ped>>16)&255,(ped>>24)&255,4,skill,end&255,end>>8];
 await page.evaluate(code=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.start(0,[],{space:new Uint8Array(code)}).thread.run(g.gameTimeMs(),100,1);
 },code);
}

// Android weapon.dat gives MP5 a 40 m range at poor skill and 45 m at professional skill.
test('a mission passenger keeps MP5 skill and a partial magazine through boarding and a seated skill change',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const {ped,car}=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return {ped:m.peds.create(4,'MALE01',{x:p.x+3,y:p.y,z:p.z}) as number,
   car:m.vehicles.create(492,{x:p.x+6,y:p.y,z:p.z},0) as number};
 });
 await page.waitForFunction(({ped,car})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(ped)?.actor&&!!m.vehicles.entity(car);
 },{ped,car});
 await page.evaluate(({ped,car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezeVehiclePosition(car,true);w.givePedWeapon(ped,29,63);
 },{ped,car});
 await setSkill(page,ped,0);
 const walking=()=>page.evaluate(ped=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(ped),info=p?.weapon?.info;
  if(!p?.actor||!info)return;
  return {skill:p.weaponSkill,row:info.skill,type:info.type,animation:info.animGroup,range:info.weaponRange,
   rounds:p.gunState.rounds,total:m.runtime.world.pedWeaponAmmo(ped,29)};
 },ped);
 await expect.poll(walking).toEqual({skill:0,row:0,type:29,animation:'uzibad',range:40,rounds:30,total:63});
 await page.evaluate(ped=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  // SET_CHAR_AMMO caps the magazine. ADD_AMMO_TO_CHAR replenishes only the reserve.
  w.setPedAmmo(ped,29,11);w.addAmmoToPed(ped,29,52);
 },ped);
 expect(await walking()).toMatchObject({rounds:11,total:63});
 await page.evaluate(({ped,car})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(ped,car,0),{ped,car});
 await page.waitForFunction(ped=>(window as any).__game.missionForProfiling().peds.entity(ped)?.weapon?.asset,ped);
 const seated=await page.evaluate(({ped,car,opcode})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped),at=w.vehiclePosition(car);
  w.givePedScriptedTask(ped,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:at.x+42,y:at.y,z:at.z+.6,
   radius:60,type:8,rightHandCarSeat:true,fireRate:100},opcode);
  return {occupant:w.pedInPassengerSeat(car,0),skill:p.weaponSkill,rounds:p.weapon.rounds,total:w.pedWeaponAmmo(ped,29)};
 },{ped,car,opcode:scmOpcode('TASK_DRIVE_BY')});
 expect.soft(seated).toEqual({occupant:ped,skill:0,rounds:11,total:63});
 // A stationary 42 m point is out of reach until the skill changes.
 await page.waitForFunction(ped=>(window as any).__game.missionForProfiling().peds.entity(ped)?.driveBy?.seconds>2,ped);
 expect.soft(await page.evaluate(ped=>(window as any).__game.missionForProfiling().peds.entity(ped).driveBy.shots,ped)).toBe(0);
 await setSkill(page,ped,2);
 await page.waitForFunction(ped=>(window as any).__game.missionForProfiling().peds.entity(ped)?.driveBy?.shots>0,ped,{timeout:8000});
 const burst=await page.evaluate(ped=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped),task=p.driveBy;
  w.clearPedTasks(ped);
  return {skill:p.weaponSkill,type:task.gunType,shots:task.shots,rounds:task.gun.rounds,total:w.pedWeaponAmmo(ped,29)};
 },ped);
 expect.soft(burst).toMatchObject({skill:2,type:29,rounds:11-burst.shots,total:63-burst.shots});
 await page.evaluate(ped=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  w.warpPedFromCarToCoord(ped,p.x+3,p.y,p.z);
 },ped);
 await page.waitForFunction(ped=>(window as any).__game.missionForProfiling().peds.entity(ped)?.actor?.player&&
  !!(window as any).__game.missionForProfiling().peds.entity(ped)?.weapon?.info,ped);
 expect(await walking()).toEqual({skill:2,row:2,type:29,animation:'uzi',range:45,rounds:11-burst.shots,total:63-burst.shots});
});
