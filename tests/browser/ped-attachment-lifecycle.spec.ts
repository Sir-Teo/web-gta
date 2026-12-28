import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.setTimeout(90000);

async function stage(page:Page,player=false){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const ids=await page.evaluate(player=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const car=m.vehicles.create(478,{x:p.x+8,y:-p.z,z:p.y+4},0);
  const object=m.runtime.game.objects.create('cardboardbox',{x:p.x-8,y:-p.z,z:p.y+4},{external:false,missionCleanup:false});
  const ped=player?1:m.peds.create(4,'MALE01',{x:p.x+3,y:-p.z,z:p.y});
  return {ped,car,box:object.handle};
 },player);
 await page.waitForFunction(({ped,car,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return !!m.vehicles.entity(car)&&(ped===1||!!m.peds.entity(ped))&&!!g.scriptObjectViews()?.bodyOf(box);
 },ids);
 await page.evaluate(({ped,car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezeVehiclePosition(car,true);
  if(ped!==1)w.setPedHealth(ped,73);
 },ids);
 return ids;
}

for(const player of [false,true])test(`${player?'CJ':'a script ped'} can switch truck → object → truck and detach once`,async({page})=>{
 const ids=await stage(page,player);
 const result=await page.evaluate(async({ped,car,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,o=m.runtime.game.objects;
  const wait=async()=>{
   const frame=g.gameFrame(),end=performance.now()+10000;
   while(g.gameFrame()-frame<3||ped!==1&&!m.peds.entity(ped)){
    if(performance.now()>end)throw Error('Attachment did not publish');
    await new Promise(requestAnimationFrame);
   }
  };
  const state=()=>{
   const p=w.pedPosition(ped),v=w.vehiclePosition(car),b=o.at(box).position;
   return {truck:w.isCharAttachedToAnyCar(ped),x:p.x,dxCar:p.x-v.x,dxBox:p.x-b.x,weapon:w.pedActiveWeapon(ped).type,
    held:ped===1?!g.sim.playerCollider.isEnabled():!!m.peds.entity(ped)?.frozen};
  };
  if(ped!==1)w.givePedWeapon(ped,22,17);
  const truck=()=>w.attachPedToCar(ped,car,{x:0,y:0,z:2},0,0,ped===1?0:29);
  truck();await wait();
  const first=state();
  w.attachPedToObject(ped,box,{x:0,y:0,z:2},0,0,ped===1?0:30);await wait();
  const onBox=state();
  truck();await wait();
  const returned=state();
  w.detachPedFromCar(ped);await wait();
  const free=state();
  const v=w.vehiclePosition(car),b=o.at(box).position;
  m.vehicles.setPosition(car,{...v,x:v.x+10});o.setPosition(box,{...b,x:b.x-10});
  await wait();
  return {first,onBox,returned,free,after:state(),health:w.pedHealth(ped),pistol:w.pedWeaponAmmo(ped,22),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Switched',player,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.first.truck).toBe(true);
 expect(Math.abs(result.first.dxCar)).toBeLessThan(.01);
 expect(result.onBox).toMatchObject({truck:false,held:true});
 expect(Math.abs(result.onBox.dxBox)).toBeLessThan(.01);
 expect(result.returned.truck).toBe(true);
 expect(Math.abs(result.returned.dxCar)).toBeLessThan(.01);
 expect(result.free).toMatchObject({truck:false,held:false});
 expect(Math.abs(result.after.x-result.free.x)).toBeLessThan(.5);
 if(!player){
  expect(result.health).toBe(73);
  expect([result.first,result.onBox,result.returned,result.free].map(s=>s.weapon)).toEqual([29,30,29,22]);
  expect(result.pistol).toBe(17);
 }
});

test('deleting a truck frees a hanging NPC without deleting the actor',async({page})=>{
 const ids=await stage(page);
 await page.evaluate(({ped,car})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.attachPedToCar(ped,car,{x:0,y:0,z:2},0,0,0);
 },ids);
 await page.waitForFunction(({ped})=>(window as any).__game.missionForProfiling().peds.entity(ped)?.offset,ids);
 const result=await page.evaluate(async({ped,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const before=w.pedPosition(ped);
  w.deleteVehicle(car);
  const attached=w.isCharAttachedToAnyCar(ped),frame=g.gameFrame();
  while(g.gameFrame()-frame<3)await new Promise(requestAnimationFrame);
  const foot=m.peds.entity(ped)?.actor;
  return {attached,parent:w.carCharIsAttachedTo(ped),alive:m.peds.exists(ped),foot:!!foot,
   health:w.pedHealth(ped),dx:foot?w.pedPosition(ped).x-before.x:null,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Deleted vehicle',JSON.stringify(result));
 expect(result).toMatchObject({attached:false,parent:-1,alive:true,foot:true,health:73,faults:[]});
 expect(Math.abs(result.dx!)).toBeLessThan(.5);
});

test('restoring the object pool cannot transfer CJ and a script ped to a new object at the same handle',async({page})=>{
 const ids=await stage(page);
 const result=await page.evaluate(async({ped,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,o=m.runtime.game.objects;
  const old=o.at(box),restore=o.prepareRestore(o.checkpoint());
  const read=()=>({cj:w.pedPosition(1).x,npc:w.pedPosition(ped).x,collision:g.sim.playerCollider.isEnabled(),
   frozen:m.peds.entity(ped)?.frozen===true});
  const wait=async()=>{
   const frame=g.gameFrame();
   while(g.gameFrame()-frame<4)await new Promise(requestAnimationFrame);
  };
  w.attachPedToObject(1,box,{x:-2,y:0,z:2},0,0,0);
  w.attachPedToObject(ped,box,{x:2,y:0,z:2},0,0,0);
  await wait();
  const before=read();
  restore();
  if(o.at(box)===old)throw Error('Object record was not replaced');
  o.setPosition(box,{...old.position,x:old.position.x-10});
  await wait();
  const after=read();
  return {before,after,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Reused object',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.before).toMatchObject({collision:false,frozen:true});
 expect(result.before.npc-result.before.cj).toBeCloseTo(4,2);
 expect(result.after).toMatchObject({collision:true,frozen:false});
 expect(Math.abs(result.after.npc-result.before.npc)).toBeLessThan(.5);
 expect(Math.abs(result.after.cj-result.before.cj)).toBeLessThan(.5);
});

for(const object of [true,false])test(`same-tick release of ${object?'a truck rider transferred to a deleted object':'a newly attached truck rider'} preserves the NPC`,async({page})=>{
 const ids=await stage(page);
 const result=await page.evaluate(async({ped,car,box,object})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,o=m.runtime.game.objects;
  w.givePedWeapon(ped,22,17);
  const end=performance.now()+10000;
  const wait=async()=>{
   if(performance.now()>end)throw Error('Pending pedestrian did not publish');
   await new Promise(requestAnimationFrame);
  };
  const truck=w.vehicleMatrix(car);
  let targetX=truck.position.x+.7*truck.right.x+2*truck.up.x;
  w.attachPedToCar(ped,car,{x:.7,y:0,z:2},0,0,29);
  if(object){
   while(!m.peds.entity(ped)?.offset)await wait();
   const parent=o.matrix(box);
   targetX=parent.position.x+2*parent.up.x;
   w.attachPedToObject(ped,box,{x:0,y:0,z:2},0,0,30);
  }
  // No animation frame or promise turn between the last attach and release.
  const pending=m.peds.entity(ped)===undefined;
  w.detachPedFromCar(ped);
  if(object)o.remove(box);
  const immediate=w.pedPosition(ped).x,frame=g.gameFrame();
  while(g.gameFrame()-frame<4||!m.peds.entity(ped))await wait();
  const foot=m.peds.entity(ped),alive=m.peds.exists(ped);
  return {pending,alive,foot:!!foot.actor,frozen:!!foot.frozen,dx:foot.actor.player.position.x-targetX,
   dxImmediate:immediate-targetX,attached:w.isCharAttachedToAnyCar(ped),health:alive&&w.pedHealth(ped),
   weapon:alive&&w.pedActiveWeapon(ped).type,pistol:alive&&w.pedWeaponAmmo(ped,22),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{...ids,object});
 console.log('Same-tick release',object,JSON.stringify(result));
 expect(result).toMatchObject({pending:true,alive:true,foot:true,frozen:false,attached:false,health:73,weapon:22,pistol:17,faults:[]});
 expect(Math.abs(result.dxImmediate)).toBeLessThan(.01);
 expect(Math.abs(result.dx)).toBeLessThan(.5);
});
