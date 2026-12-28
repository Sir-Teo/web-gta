import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [weapon,initial,action] of [
 [22,false,'attacks the NRG when CJ boards during combat'],
 [3,false,'pulls CJ off the NRG when he boards during combat'],
 [22,true,'pulls CJ off the NRG when he starts seated'],
] as const)test(`06E4 script officer with weapon ${weapon} outside pursuit ${action}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({weapon,initial,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(check:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+6500;
   while(!check()&&g.gameTimeMs()<end)await frame();
   if(!check())throw Error('Timed out waiting for '+label);
  };
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),p=bike.body.translation(),x=p.x-2;
  w.freezeVehiclePosition(id,true);
  await mount.clips.load(bike.assets.animGroup);
  const actor=m.peds.create(6,'LAPD1',{x,y:-p.z,z:g.groundAt(x,p.z,p.y+5)});
  await wait(()=>!!m.peds.entity(actor)&&bike.canStepOut(),'a stopped NRG and the officer');
  const cop=m.peds.entity(actor),pursuing=()=>g.pedestrians().pursuers.has(cop);
  const seated=()=>w.vehicleDriver(id)===1&&w.pedVehicle(1)===id;
  const board=async()=>{w.warpPedIntoCar(1,id);await wait(seated,'CJ driving');};
  g.setWantedLevel(0);
  w.givePedWeapon(actor,weapon,weapon===22?75:1);
  await wait(()=>w.pedActiveWeapon(actor)?.type===weapon,'the assigned weapon');
  if(initial)await board();
  w.givePedScriptedTask(actor,{kind:'arrestPed',target:1},arrest);
  if(!initial){
   await wait(()=>cop.order?.kind==='arrestPed'&&cop.retaliate>0&&!seated(),'combat on foot');
   await board();
  }
  const equipped=w.pedActiveWeapon(actor).type,end=g.gameTimeMs()+5000;
  let pursuit=false,elbow=false,jacked=false,fall=false,attack=false,heldMs=0;
  let since:number|undefined;
  while(g.gameTimeMs()<end){
   pursuit||=pursuing();
   elbow||=/^bike_elbow/.test(cop.view.reactionName);
   jacked||=mount.phase==='jacked';
   fall||=g.render().nativeCharacter?.reactionName==='bike_fall_off';
   const target=cop.order?.attack;
   if(target?.car?.car?.body===bike.body&&!target.melee){
    const now:number=g.gameTimeMs();
    attack=true;since??=now;
    heldMs=now-since;
   }else since=undefined;
   if(heldMs>=500||fall&&!seated())break;
   await frame();
  }
  return {equipped,pursuit,elbow,jacked,fall,attack,heldMs,seated:seated(),faults:g.state().subsystemFaults};
 },{weapon,initial,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('Bike arrest choice',JSON.stringify(result));
 expect(result).toMatchObject({equipped:weapon,pursuit:false,faults:[]});
 if(weapon===22&&!initial){
  expect(result).toMatchObject({attack:true,elbow:false,jacked:false,fall:false,seated:true});
  expect(result.heldMs).toBeGreaterThanOrEqual(500);
 }else{
  expect(result).toMatchObject({attack:false,elbow:true,jacked:true,fall:true,seated:false});
 }
 expect(errors).toEqual([]);
});
