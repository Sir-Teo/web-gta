import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const update of [false,true])test(update?
 '06E4 preserves mid-pullout changes to a patrol driver’s health and armour':
 '06E4 pulls the borrowed patrol driver out once and keeps the officer and scanner reference',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.paths&&g.police().defaultPoliceCar()===596&&g.pedestrians()?.catalog;
 });
 const result=await page.evaluate(async({arrest,update})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const entry=g.carEntry(),police=g.police(),frame=()=>new Promise(requestAnimationFrame);
  const wait=async(check:()=>boolean,ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(!check()&&g.gameTimeMs()<end)await frame();
   return check();
  };
  g.setWantedLevel(0);
  const {random,canSpawn}=police;
  let car;
  try{
   // Permit an in-view patrol with a single officer at zero stars.
   police.random=()=>.75;police.canSpawn=()=>true;
   car=await police.spawnPatrol({x:2499,y:g.groundAt(2499,1680,30),z:1680},Math.PI/2);
  }finally{police.random=random;police.canSpawn=canSpawn;}
  if(!car)throw Error('No patrol car');
  m.world.setScriptVehicleFrozen(car,true);
  await entry.clips.load(car.animGroup);
  const unit=police.units.find((u:any)=>u.car===car);
  const scanned=()=>crowd.playerPedScanner.references.find((r:any)=>r?.body?.car===car&&r.body.seat==='driver');
  if(!await wait(()=>!!scanned(),4000))throw Error('Patrol driver not seen');
  const ref=scanned(),rider=ref.body;
  const ambient=!!rider.populationSeat&&m.peds.handleOf(rider)===undefined;
  const vehicle=m.vehicles.handleFor(car,car.modelId),target=w.vehicleDriver(vehicle);
  if(target<=1||m.peds.entity(target)!==rider)throw Error('GET_DRIVER_OF_CAR did not return the patrol officer');
  w.setPedHealth(target,76);m.peds.setArmour(target,29);
  const centre=car.body.translation(),point=car.worldPoint(entry.doorPoint(car,'left'));
  const dx=point.x-centre.x,dz=point.z-centre.z,scale=.75/Math.hypot(dx,dz);
  const x=point.x+dx*scale,z=point.z+dz*scale;
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:g.groundAt(x,z,point.y+5)});
  if(!await wait(()=>!!m.peds.entity(actor),5000))throw Error('Arresting officer failed to spawn');
  const cop=m.peds.entity(actor),known=new Set(crowd.people);
  w.givePedWeapon(actor,3,1);
  w.setVehicleDoorLock(vehicle,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  if(!await wait(()=>cop.order?.door?.phase==='locked',5000)||!await wait(()=>cop.order?.attack?.car===car,3500))
   throw Error('Expected a refused attempt followed by a vehicle attack');
  w.setVehicleDoorLock(vehicle,1);
  const key=car.body.handle;
  let mid:{health:number;armour:number;seated:boolean;seconds:number}|undefined;
  let lost=false,duplicate=false,pair,drawn=false,getUp:string|undefined;
  await wait(()=>{
   lost||=!m.peds.exists(target)||cop.order?.target!==target||w.scriptTaskStatus(actor,arrest)!==1;
   const pose=entry.npcPoses().find(({pose}:any)=>pose.car===car&&pose.insideVehicle)?.pose;
   if(pose&&/pullout/i.test(cop.view.reactionName)){
    pair??={victim:pose.clip,officer:cop.view.reactionName,original:pose.who?.populationSeat===rider.populationSeat};
    if(update&&!mid&&pose.seconds>.35){
     // The patrol has released this seat, but the borrowed handle
     // still belongs to the officer in CAR_jackedLHS.
     w.setPedHealth(target,58);m.peds.setArmour(target,11);
     mid={health:w.pedHealth(target),armour:m.peds.armourOf(target),seated:m.peds.entity(target)===rider,seconds:pose.seconds};
    }
    const views=g.occupants().views;
    if(views.get('leaving:'+key+':0')?.model===unit.member.model){
     drawn=true;
     duplicate||=views.has('police:'+key+':0')||views.has('driver:'+key);
    }
   }
   const current=m.peds.entity(target);
   if(current?.officer&&/^getup/i.test(current.view.reactionName))getUp=current.view.reactionName;
   return !!getUp;
  },8500);
  const foot=m.peds.entity(target);
  const newBodies=crowd.people.filter((p:any)=>!known.has(p)&&Math.hypot(p.actor.player.position.x-centre.x,p.actor.player.position.z-centre.z)<6);
  return {mid,ambient,pair,drawn,duplicate,getUp,lost,role:!!foot?.officer,model:foot?.modelRef,expected:unit.member.model,
   same:!!foot&&m.peds.handleOf(foot)===target&&ref.body===foot,oneBody:newBodies.length===1&&newBodies[0]===foot,
   health:m.peds.healthOf(target),armour:m.peds.armourOf(target),onFoot:w.pedVehicle(target)==null,
   empty:!unit.seats[0]&&w.vehicleDriver(vehicle)===-1,arrested:!!foot&&w.hasCharBeenArrested(target)};
 },{arrest:scmOpcode('TASK_CHAR_ARREST_CHAR'),update});
 console.log('patrol pullout',JSON.stringify(result));
 if(update)expect(result.mid).toMatchObject({health:58,armour:11,seated:true});
 expect(result).toMatchObject({ambient:true,pair:{victim:'car_jackedlhs',officer:'car_pullout_lhs',original:true},
  drawn:true,duplicate:false,lost:false,getUp:'getup_front',role:true,model:result.expected,same:true,oneBody:true,
  health:update?58:76,armour:update?11:29,onFoot:true,empty:true,arrested:false});
});
