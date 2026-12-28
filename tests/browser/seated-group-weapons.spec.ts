import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// Android assets/data/weapon.dat assigns MICRO_UZI and TEC9 to slot 4.
// GET_CHAR_WEAPON_IN_SLOT uses a one-based slot and returns the pickup model.
const uzi={current:28,weapon:28,ammo:73,model:352,uzi:73,tec:0};
const tec={current:32,weapon:32,ammo:37,model:372,uzi:0,tec:37};
const empty={current:0,weapon:0,ammo:0,model:-1,uzi:0,tec:0};
const int=(n:number)=>[1,n&255,(n>>8)&255,(n>>16)&255,(n>>24)&255],out=(i:number)=>[3,i,0];
function op(command:string,...args:number[][]){
 const code=scmOpcode(command);
 return [code&255,code>>8,...args.flat()];
}
async function readWeapon(page:Page,handle:number,changes:number[]=[]){
 const ped=int(handle);
 const code=[...changes,
  ...op('GET_CURRENT_CHAR_WEAPON',ped,out(0)),...op('GET_CHAR_WEAPON_IN_SLOT',ped,int(5),out(1),out(2),out(3)),
  ...op('GET_AMMO_IN_CHAR_WEAPON',ped,int(28),out(4)),...op('GET_AMMO_IN_CHAR_WEAPON',ped,int(32),out(5)),
  ...op('TERMINATE_THIS_SCRIPT')];
 return page.evaluate(code=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const thread=r.start(0,[],{space:new Uint8Array(code)}).thread;
  thread.run(g.gameTimeMs(),100,1);
  const get=(i:number)=>thread.locals.getInt32(i*4,true);
  return {current:get(0),weapon:get(1),ammo:get(2),model:get(3),uzi:get(4),tec:get(5)};
 },code);
}

async function boardArmedRecruit(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const entry=g.carEntry(),p=g.sim.player.position,stats=m.runtime.game.stats;
  const car=await g.fleet().spawnScriptCar(492,{x:p.x-3,y:p.y+.5,z:p.z-2.5},0);
  await entry.clips.load(car.animGroup);
  const door=car.worldPoint(entry.seatDoorPoint(car,0));
  const recruit=await new Promise<Pedestrian|undefined>(resolve=>{
   if(!crowd.spawnParkedDriver('FAM1',{x:door.x,y:p.y,z:door.z},0,1,{health:81,armour:0},resolve))resolve(undefined);
  });
  if(!recruit)throw new Error('Failed to stage FAM1');
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  if(crowd.groupControl('forward',{handle:recruit.collider.handle,range:10})!=='joined')throw new Error('Recruitment failed');
  const handle=w.groupMember(w.getPlayerGroup(),0) as number;
  if(m.peds.entity(handle)!==recruit)throw new Error('Wrong recruit');
  return {handle,id:recruit.id,vehicle:m.vehicles.handleFor(car,492) as number};
 });
 const {handle}=setup;
 expect(await readWeapon(page,handle,[...op('REMOVE_ALL_CHAR_WEAPONS',int(handle)),...op('GIVE_WEAPON_TO_CHAR',int(handle),int(28),int(73))])).toEqual(uzi);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.weapon?.info.type===28,handle);
 await page.evaluate(vehicle=>{
  const g=(window as any).__game,entry=g.carEntry();
  entry.warpIn(g.missionForProfiling().vehicles.entity(vehicle));entry.stepPassengers(1/60);
 },setup.vehicle);
 await page.waitForFunction(({handle,vehicle})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return m.vehicles.entity(vehicle).canStepOut()&&w.pedVehicle(handle)===vehicle&&w.pedVehicle(1)===vehicle&&w.pedInPassengerSeat(vehicle,0)===handle;
 },setup,{timeout:15000});
 return setup;
}

async function leaveCar(page:Page,{handle,id}:{handle:number;id:number}){
 await page.keyboard.press('KeyF');
 await page.waitForFunction(({handle,id})=>(window as any).__game.missionForProfiling().peds.entity(handle)?.id===id,
  {handle,id},{timeout:15000});
}

for(const action of ['keep','change ammo','replace','holster','select pistol','remove','clear all'] as const)
test('street recruit weapon and ammunition through boarding and exit ('+action+')',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {handle,id}=await boardArmedRecruit(page);
 const ped=int(handle);
 expect.soft(await readWeapon(page,handle),'on boarding').toEqual(uzi);
 const grant=op('GIVE_WEAPON_TO_CHAR',ped,int(32),int(19));
 if(action==='replace'){
  // Replacing a weapon in the SMG slot carries over the existing ammunition.
  expect.soft(await readWeapon(page,handle,grant),'before SET_CHAR_AMMO').toEqual({...tec,ammo:92,tec:92});
 }
 const {expected,changes}={
  keep:{expected:uzi,changes:[]},
  'change ammo':{expected:{...uzi,uzi:9,ammo:9},changes:op('SET_CHAR_AMMO',ped,int(28),int(9))},
  replace:{expected:tec,changes:[...op('SET_CHAR_AMMO',ped,int(32),int(33)),...op('ADD_AMMO_TO_CHAR',ped,int(32),int(4))]},
  holster:{expected:{...uzi,current:0},changes:op('SET_CURRENT_CHAR_WEAPON',ped,int(0))},
  'select pistol':{expected:{...uzi,current:22},changes:op('GIVE_WEAPON_TO_CHAR',ped,int(22),int(11))},
  remove:{expected:empty,changes:op('REMOVE_WEAPON_FROM_CHAR',ped,int(28))},
  'clear all':{expected:empty,changes:[...grant,...op('REMOVE_ALL_CHAR_WEAPONS',ped)]},
 }[action];
 if(changes.length)expect.soft(await readWeapon(page,handle,changes),'in the seat').toEqual(expected);
 await leaveCar(page,{handle,id});
 expect.soft(await readWeapon(page,handle),'after leaving').toEqual(expected);
 const walking=()=>page.evaluate(handle=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(handle);
  return {member:w.groupMember(w.getPlayerGroup(),0),onFoot:w.pedVehicle(handle)===undefined,held:p.weapon?.info.type??0};
 },handle);
 // Rendering can finish loading a newly selected weapon after its script state changes.
 await expect.poll(walking).toEqual({member:handle,onFoot:true,held:expected.current});
 if(action==='holster'||action==='select pistol')
  expect(await readWeapon(page,handle,op('SET_CURRENT_CHAR_WEAPON',ped,int(28)))).toEqual(uzi);
 if(action==='select pistol'){
  const slot=await page.evaluate(handle=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponInSlot(handle,2),handle);
  expect(slot).toEqual({type:22,ammo:11,model:346});
 }
 expect(errors).toEqual([]);
});

async function startBurst(page:Page,handle:number,vehicle:number){
 await page.evaluate(({handle,vehicle,opcode})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,at=w.vehiclePosition(vehicle);
  w.givePedScriptedTask(handle,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:at.x+12,y:at.y,z:at.z+.6,
   radius:30,type:8,rightHandCarSeat:true,fireRate:100},opcode);
 },{handle,vehicle,opcode:scmOpcode('TASK_DRIVE_BY')});
}

test('a passenger fires only his two Tec-9 rounds and returns to the street with no ammunition',async({page})=>{
 test.setTimeout(120000);
 const {handle,id,vehicle}=await boardArmedRecruit(page),ped=int(handle);
 const two=await readWeapon(page,handle,[...op('GIVE_WEAPON_TO_CHAR',ped,int(32),int(2)),...op('SET_CHAR_AMMO',ped,int(32),int(2))]);
 expect.soft(two).toEqual({...tec,ammo:2,tec:2});
 await startBurst(page,handle,vehicle);
 await page.waitForFunction(handle=>(window as any).__game.missionForProfiling().peds.entity(handle)?.driveBy?.shots>=2,
  handle,{timeout:12000});
 // Leave the same target in range long enough for another burst.
 const second=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+1500,second);
 const burst=await page.evaluate(handle=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const task=m.peds.entity(handle).streetPassenger.driveBy;
  return {type:task?.gunType,shots:task?.shots,shooting:w.pedIsShooting(handle),ammo:w.pedWeaponAmmo(handle,32)};
 },handle);
 expect.soft(burst).toEqual({type:32,shots:2,shooting:false,ammo:0});
 await leaveCar(page,{handle,id});
 expect(await readWeapon(page,handle)).toMatchObject({ammo:0,uzi:0,tec:0});
});

test('a partial magazine survives holstering, a second drive-by task and returning to the street',async({page})=>{
 test.setTimeout(120000);
 const {handle,id,vehicle}=await boardArmedRecruit(page),ped=int(handle);
 let spent=0;
 for(let run=0;run<2;run++){
  await startBurst(page,handle,vehicle);
  await page.waitForFunction(handle=>{
   const g=(window as any).__game,r=g.missionForProfiling().peds.entity(handle);
   const key='passenger:'+r.car.car.body.handle+':1';
   return r.driveBy?.shots>0&&g.occupants().views.get(key)?.gun;
  },handle,{timeout:12000});
  const burst=await page.evaluate(handle=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,r=m.peds.entity(handle);
   const view=g.occupants().views.get('passenger:'+r.car.car.body.handle+':1');
   const task=r.driveBy,armed=r.streetPassenger.keep.weapon;
   const rendered=view.gun.model===armed.asset.model&&view.gun.root.parent===view.view.hand();
   w.clearPedTasks(handle);
   return {rendered,type:armed.info.type,shots:task.shots,rounds:task.gun.rounds,retained:r.weapon.rounds,
    total:w.pedWeaponAmmo(handle,28),stopped:!r.driveBy};
  },handle);
  spent+=burst.shots;
  // The standard-skill Micro Uzi has a 50-round magazine and began with 73 in total.
  expect(burst).toMatchObject({rendered:true,type:28,rounds:50-spent,retained:50-spent,total:73-spent,stopped:true});
  if(!run){
   const carried={...uzi,ammo:73-spent,uzi:73-spent};
   expect(await readWeapon(page,handle,op('SET_CURRENT_CHAR_WEAPON',ped,int(0)))).toEqual({...carried,current:0});
   expect(await readWeapon(page,handle,op('SET_CURRENT_CHAR_WEAPON',ped,int(28)))).toEqual(carried);
  }
 }
 await leaveCar(page,{handle,id});
 expect(await readWeapon(page,handle)).toEqual({...uzi,ammo:73-spent,uzi:73-spent});
 await expect.poll(()=>page.evaluate(handle=>(window as any).__game.missionForProfiling().peds.entity(handle).gunState?.rounds,handle))
  .toBe(50-spent);
});

for(const clear of [true,false])
test('a late Tec-9 model cannot undo a seated '+(clear?'removal':'switch to an MP5'),async({page})=>{
 test.setTimeout(120000);
 const {handle,id}=await boardArmedRecruit(page),ped=int(handle);
 // Hold the actual model result at the loader boundary, leaving inventory commands synchronous.
 await page.evaluate(()=>{
  const g=(window as any).__game,crowd=g.pedestrians(),load=crowd.loadHeldWeapon;
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  crowd.loadHeldWeapon=function(this:any,type:number,skill:number){
   const result=load.call(this,type,skill);
   if(type!==32)return result;
   crowd.loadHeldWeapon=load;
   const pending=Promise.all([result,gate]).then(([weapon])=>weapon);
   g.releaseTec=async()=>{release();return (await pending).info.type;};
   return pending;
  };
 });
 expect(await readWeapon(page,handle,op('GIVE_WEAPON_TO_CHAR',ped,int(32),int(19)))).toEqual({...tec,ammo:92,tec:92});
 const next=clear?op('REMOVE_WEAPON_FROM_CHAR',ped,int(32)):op('GIVE_WEAPON_TO_CHAR',ped,int(29),int(3));
 const expected=clear?empty:{current:29,weapon:29,ammo:95,model:353,uzi:0,tec:0};
 expect(await readWeapon(page,handle,next)).toEqual(expected);
 if(!clear)await page.waitForFunction(handle=>(window as any).__game.missionForProfiling().peds.entity(handle)
  .streetPassenger.keep.weapon?.info.type===29,handle,{timeout:10000});
 expect(await page.evaluate(()=>(window as any).__game.releaseTec())).toBe(32);
 expect(await page.evaluate(handle=>(window as any).__game.missionForProfiling().peds.entity(handle)
  .streetPassenger.keep.weapon?.info.type??0,handle)).toBe(expected.current);
 await leaveCar(page,{handle,id});
 expect(await readWeapon(page,handle)).toEqual(expected);
 expect(await page.evaluate(handle=>(window as any).__game.missionForProfiling().peds.entity(handle).weapon?.info.type??0,handle))
  .toBe(expected.current);
});
