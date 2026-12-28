import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';

for(const seat of [0,'driver'] as const)test(`0622 airborne police car ${seat===0?'passenger':'driver'} keeps launch velocity and stays down in flight`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:480},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:30000});
 expect(scmOpcode('IS_CHAR_IN_AIR')).toBe(0x0818);
 const result=await page.evaluate(async({seat,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(596,{x:2499,y:-1662,z:-100},0);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),body=car.car.body;
  await g.carEntry().clips.load(car.assets.animGroup);
  const rider=m.peds.createInCar(4,'MALE01',vehicle,seat);
  const ready=g.gameTimeMs()+8000;
  while((!m.peds.entity(rider)||!car.canStepOut()||!car.wheelGround.some(Boolean))&&g.gameTimeMs()<ready)await frame();
  if(w.pedVehicle(rider)!==vehicle||!car.wheelGround.some(Boolean))throw Error('Rider or collision not ready');
  w.setPedHealth(rider,1000);
  // The car continues falling while the on-foot model loads. Compare the
  // velocity just after SetPedOut with the initial, pre-gravity ped velocity.
  const door=m.world.scriptVehicleSeatDoor,roll=m.world.rollOutScriptPed;
  let launch,received;
  m.world.scriptVehicleSeatDoor=(v:unknown,s:unknown,jump:boolean)=>{
   const result=door(v,s,jump);
   if(v===car&&jump)launch={...body.linvel()};
   return result;
  };
  m.world.rollOutScriptPed=(ped:any,...args:unknown[])=>{
   roll(ped,...args);
   if(ped.air)received={...ped.air.h,y:ped.air.vz};
  };
  const at=body.translation(),heading=car.heading();
  body.setTranslation({...at,y:at.y+75},true);
  body.setLinvel({x:24*Math.sin(heading),y:7,z:24*Math.cos(heading)},true);
  const seatedAir=w.pedIsInAir(rider);
  w.givePedScriptedTask(rider,{kind:'leaveCarImmediately',vehicle},leave);
  const deadline=g.gameTimeMs()+3000;
  while(!m.peds.entity(rider)?.actor&&g.gameTimeMs()<deadline)await frame();
  m.world.scriptVehicleSeatDoor=door;m.world.rollOutScriptPed=roll;
  const ped=m.peds.entity(rider),start=g.gameTimeMs();
  if(!ped?.actor||w.pedVehicle(rider)!=null)throw Error('No on-foot JumpOut handoff');
  const sample=()=>{
   const pos=ped.actor.player.position;
   return {ms:g.gameTimeMs()-start,x:pos.x,y:pos.y,z:pos.z,air:w.pedIsInAir(rider),
    vz:ped.air?.vz,clip:ped.view.reactionName,down:ped.down>0,health:w.pedHealth(rider)};
  };
  const first=sample(),rows=[first];
  // Wait beyond the rollout and ordinary GetUp while the street is still far below.
  while(g.gameTimeMs()-start<2400){await frame();rows.push(sample());}
  const last=rows.at(-1)!;
  const recovery=[];
  do{await frame();recovery.push(sample());}while((ped.air||ped.down>0)&&g.gameTimeMs()-start<7500);
  return {seatedAir,launch,received,first,last,rise:Math.max(...rows.map(row=>row.y))-first.y,
   landed:recovery.find(row=>!row.air),up:recovery.some(row=>!row.air&&row.clip?.startsWith('getup')),
   recovered:recovery.at(-1)!,weapon:w.pedLastWeaponDamage(rider),
   travel:Math.hypot(last.x-first.x,last.z-first.z),
   stood:rows.find(row=>!row.air||!row.down||row.clip?.startsWith('getup'))};
 },{seat,leave:scmOpcode('TASK_LEAVE_CAR_IMMEDIATELY')});
 console.log(seat,JSON.stringify(result));
 expect(result.seatedAir).toBe(false);
 expect(result.launch).toBeDefined();
 expect(result.received).toEqual(result.launch);
 expect(result.first).toMatchObject({clip:seat===0?'car_rollout_rhs':'car_rollout_lhs',air:true,down:true});
 expect(result.first.vz).toBeGreaterThan(0);
 expect(result.rise).toBeGreaterThan(.1);
 expect(result.travel).toBeGreaterThan(35);
 expect(result.last.vz).toBeLessThan(0);
 expect(result.last.y).toBeGreaterThan(30);
 expect(result.last.clip).toBe('fall_fall');
 expect(result.stood).toBeUndefined();
 expect(result.landed?.down).toBe(true);
 expect(result.up).toBe(true);
 expect(result.recovered).toMatchObject({air:false,down:false});
 expect(result.recovered.health).toBeGreaterThan(0);
 expect(result.recovered.health).toBeLessThan(result.last.health);
 expect(result.weapon).toBe(54);
 expect(errors).toEqual([]);
});
