import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 0x6485d4 and 0x649e8c. A coach driver is approached on the left
// but exits on the right. The bus driver keeps the ordinary paired clips.
for(const [model,clip,side] of [[437,'coach_outr','right'],[432,'tank_getout_lhs','left'],[431,'bus_jacked_lhs','left']] as const)
for(const player of [false,true])test(`06E4 retries the locked ${model} driver door with ${player?'CJ':'an NPC'} at the wheel`,async({page})=>{
 test.setTimeout(100000);
 const faults:string[]=[];page.on('pageerror',e=>faults.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,player,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(done:()=>boolean,ms=6000)=>{
   const end=g.gameTimeMs()+ms;
   while(!done()&&g.gameTimeMs()<end)await frame();
   if(!done())throw Error('Vehicle or arrest task did not reach its starting state');
  };
  const id=m.vehicles.create(model,{x:2498,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await entry.clips.load(car.animGroup);
  const target=player?1:m.peds.createInCar(4,'MALE01',id,'driver');
  if(player){
   m.runtime.game.playerInfo.canDoDriveBy=true;
   w.givePedWeapon(1,32,60);w.givePedWeapon(1,31,120);w.setPedCurrentWeapon(1,31);
   w.warpPedIntoCar(1,id);
  }else await wait(()=>!!m.peds.entity(target));
  await wait(()=>car.canStepOut()&&car.wheelGround.some(Boolean)&&w.vehicleDriver(id)===target);
  const point=car.worldPoint(entry.doorPoint(car,'left')),centre=car.body.translation();
  const dx=point.x-centre.x,dz=point.z-centre.z,k=.75/Math.hypot(dx,dz);
  const x=point.x+dx*k,z=point.z+dz*k,y=g.groundAt(x,z,point.y+5);
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:y});
  await wait(()=>!!m.peds.entity(actor));
  const cop=m.peds.entity(actor);
  g.setWantedLevel(0);
  if(!player)w.setPedHealth(target,83);
  w.givePedWeapon(actor,3,1);
  w.setVehicleDoorLock(id,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  await wait(()=>cop.order?.door?.phase==='locked');
  const lock=cop.view.reactionName;
  await wait(()=>cop.order?.refusedCar===car);
  const before=player?w.pedActiveWeapon(1).type:undefined;
  w.setVehicleDoorLock(id,1);
  const start=g.gameTimeMs(),phases=new Set<string>(),clips=new Set<string>();
  const seated=()=>w.pedVehicle(target)===id;
  let victim,ending,held=true,arrested=false,paired=false,waited=false;
  while(g.gameTimeMs()-start<12500){
   const d=cop.order?.door;
   if(d)phases.add(d.phase+':'+d.side);
   const pose=player?entry.pose():entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.seat===0)?.pose;
   const body=player?undefined:m.peds.entity(target);
   arrested||=player?g.state().wanted.arrested:!!body?.arrested;
   if(seated()&&pose&&pose.car===car&&(!player||!entry.seated)){
    clips.add(pose.clip);
    const key=pose.clip;
    if(!victim&&pose.seconds>.12){
     victim={key,side:pose.local?.x>0?'right':'left',seat:w.vehicleDriver(id)===target,
      weapon:player?w.pedActiveWeapon(1).type:undefined,issuer:d?.phase,door:d?.drag?.door};
    }
    held&&=w.vehicleDriver(id)===target&&w.scriptTaskStatus(actor,arrest)===1&&cop.order?.target===target;
    waited||=d?.phase==='waitForPullout';
    paired||=d?.phase==='pullout'||/pullout/.test(cop.view.reactionName);
   }
   if(!seated()&&(player||body?.actor)){
    ending={down:player?g.sim.knockdown>0:body.down>0,driver:w.vehicleDriver(id),elapsed:g.gameTimeMs()-start,
     health:player?undefined:w.pedHealth(target),weapon:player?w.pedActiveWeapon(1).type:undefined};
    break;
   }
   if(arrested)break;
   await frame();
  }
  return {lock,before,phases:[...phases],clips:[...clips],victim,ending,held,arrested,paired,waited};
 },{model,player,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('special driver',model,player,JSON.stringify(result));
 expect(result.phases).toContain('open:left');
 expect(result.clips).toEqual([clip]);
 expect(result.victim).toMatchObject({key:clip,side,seat:true,door:2});
 expect(result).toMatchObject({held:true,arrested:false,paired:model===431,waited:true,ending:{down:model===431,driver:-1}});
 if(player)expect(result).toMatchObject({before:32,victim:{weapon:model===431?32:31},ending:{weapon:31}});
 else expect(result.ending?.health).toBe(83);
 expect(faults).toEqual([]);
});
