import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';
/** TWAR7: OG Loc rides with CJ, hates Freddy's ped type (MISSION1), and the group's decision maker hands the hate to
 * his own, which answers it with TASK_SIMPLE_GANG_DRIVEBY: he sees Freddy and leans out firing (nativeRiderThreat). */
for(const mode of ['member','mission','group','driver','default']){
const driver=mode==='driver',direct=mode!=='member'&&mode!=='mission';
test(mode==='mission'?'a mission gang passenger keeps the 30 m script sense range after boarding':mode==='default'?'WUZI1 uses the player group default to open fire without a group override':driver?'a mission driver alerts an armed passenger without firing from the wheel':direct?'CAT2 assigns a drive-by to the other passengers when one spots an enemy':
 'TWAR7 delegates a drive-by to the passenger who spotted the enemy',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const w=(fn:string,...args:unknown[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 const at=await page.evaluate(()=>{const p=(window as any).__game.state().player.position;return {x:p.x,y:-p.z,z:p.y};});
 const made=await page.evaluate(at=>{const m=(window as any).__game.missionForProfiling(),dms=m.runtime.game.decisionMakers;
  return {car:m.vehicles.create(400,{x:at.x+3,y:at.y+8,z:at.z},0),homie:m.peds.create(8,'MALE01',{x:at.x+5,y:at.y+8,z:at.z}),
   pedDm:dms.load(2,false,false),groupDm:dms.load(0,false,true)};},at);
 await page.waitForFunction(m=>{const g=(window as any).__game.missionForProfiling();return !!g.vehicles.entity(m.car)&&!!g.peds.entity(m.homie);},made,{timeout:60000});
 // Both scripts clear the default response first. TWAR7 delegates the decision to the member, while
 // CAT2 assigns the passenger group directly (main.scm +1245373).
 if(!driver&&mode!=='default'){
  await w('clearPedDecisionMakerEventResponse',made.pedDm,36);
  await w('clearGroupDecisionMakerEventResponse',made.groupDm,36);
  if(!direct)await w('addPedDecisionMakerEventResponse',made.pedDm,36,1022,{respect:0,hate:100,like:0,dislike:0},true,true);
  await w('addGroupDecisionMakerEventResponse',made.groupDm,36,direct?1516:1510,{respect:0,hate:100,like:0,dislike:0},true,false);
 }
 const group=driver?await w('createGroup',0):await w('getPlayerGroup',0);
 if(mode!=='default')await w('setGroupDecisionMaker',group,made.groupDm);
 const toggleScanner=(inCar:boolean)=>w('givePedScriptedTask',made.homie,
  {kind:'togglePedThreatScanner',onFoot:false,inCar,duringScriptTask:false},0x688);
 await toggleScanner(false);
 if(driver)await w('warpPedIntoCar',made.homie,made.car);
 else{
  await w('warpPedIntoCar',1,made.car);
  await w('warpPedIntoCarAsPassenger',made.homie,made.car,0);
 }
 await expect.poll(()=>page.evaluate(m=>!!(window as any).__game.missionForProfiling().peds.entity(m.homie)?.rider,made),{timeout:30000}).toBe(true);
 // SMOKE1 914042 and TWAR7 854990 set OG Loc's range after the passenger warp.
 if(mode==='member')await w('setPedSenseRange',made.homie,80);
 await w('setPedDecisionMaker',made.homie,made.pedDm);
 await w('givePedWeapon',made.homie,32,30000);
 await w(driver?'setGroupLeader':'setGroupMember',group,made.homie);
 // The second rider cannot originate a response and has no personal firing order.
 const second=await page.evaluate(at=>(window as any).__game.missionForProfiling().peds.create(8,'MALE01',{x:at.x+6,y:at.y+8,z:at.z}),at);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),second,{timeout:30000});
 await w('givePedScriptedTask',second,{kind:'togglePedThreatScanner',onFoot:false,inCar:false,duringScriptTask:false},0x688);
 await w('warpPedIntoCarAsPassenger',second,made.car,1);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.rider,second,{timeout:30000});
 await w('givePedWeapon',second,32,30000);
 await w('setGroupMember',group,second);
 const threat=(homie=made.homie)=>page.evaluate(m=>{const r=(window as any).__game.missionForProfiling().peds.entity(m.homie);return {threat:!!r?.threat,driveBy:!!r?.driveBy,side:r?.driveBy?.side,range:r?.threat?.range,shots:r?.driveBy?.shots??0};},{homie});
 await w('setPedRelationship',made.homie,4,24);
 // Freddy: CREATE_CHAR 24 (MISSION1), twelve units up the street.
 const freddy=await page.evaluate(at=>(window as any).__game.missionForProfiling().peds.create(24,'MALE01',{x:at.x+3,y:at.y+20,z:at.z}),at);
 await page.waitForFunction(handle=>!!(window as any).__game.missionForProfiling().peds.entity(handle),freddy,{timeout:30000});
 // Disabling the scanner on foot carries through boarding and the first scan interval.
 const start=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()-start>=4000,start,{timeout:20000});
 expect(await threat()).toEqual({threat:false,driveBy:false,side:undefined,range:undefined,shots:0});
 expect(await w('pedHealth',freddy)).toBe(100);
 // The script can enable scanning while he is seated.
 await toggleScanner(true);
 const shooter=driver?second:made.homie;
 await expect.poll(async()=>(await threat(shooter)).driveBy,{timeout:20000}).toBe(true);
 expect(await page.evaluate(m=>(window as any).__game.missionForProfiling().vehicles.entity(m.car).health,made)).toBe(1000);
 // Member responses add 5 to the sense range, group orders use 60.
 expect(await threat(shooter)).toMatchObject({side:driver?'left':'right',range:direct?60:mode==='member'?85:35});
 expect(await threat(second)).toMatchObject({side:direct?'left':undefined,range:direct?60:undefined});
 // He leans out and fires at him.
 await expect.poll(async()=>(await threat(shooter)).shots,{timeout:20000}).toBeGreaterThan(0);
 if(driver)expect(await threat()).toMatchObject({driveBy:false,shots:0});
 else if(direct)await expect.poll(async()=>(await threat(second)).shots,{timeout:20000}).toBeGreaterThan(0);
 // Dead, he is no threat, and the drive-by ends.
 await w('killPed',freddy);
 await expect.poll(async()=>(await threat(shooter)).driveBy,{timeout:10000}).toBe(false);
 expect((await threat(second)).driveBy).toBe(false);
 expect(errors).toEqual([]);
});
}

test('seated behavior settings apply before the next sequence step and survive getting out',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const car=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),car=m.vehicles.create(492,{x:2470,y:-1664,z:-100},0);
  await m.vehicles.whenSettled(car);return car;
 });
 const actor=await page.evaluate(car=>(window as any).__game.missionForProfiling().peds.createInCar(7,'FAM1',car,0),car);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.rider,actor);
 const seated=await page.evaluate(({actor,opcode})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(actor);
  const dm=m.runtime.game.decisionMakers.load(2,false,false);
  w.givePedSequence(actor,[
   {kind:'setDecisionMaker',decisionMaker:dm},{kind:'kindaStayInSamePlace',state:true},
   {kind:'setIgnoreWeaponRangeFlag',state:true},{kind:'standStill',time:5000},
  ],false,opcode);
  return {expected:m.runtime.game.decisionMakers.actualIndex(dm),decision:p.decisionMaker,
   stay:p.kindaStayInSamePlace,range:p.ignoreWeaponRange,step:w.pedSequenceProgress(actor),seat:p.seat};
 },{actor,opcode:scmOpcode('PERFORM_SEQUENCE_TASK')});
 expect(seated).toMatchObject({decision:seated.expected,stay:true,range:true,step:3,seat:0});
 await page.evaluate(({actor,car})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,q=m.vehicles.positionOf(car);
  w.clearPedTasks(actor);w.warpPedFromCarToCoord(actor,q.x+3,q.y,q.z);
 },{actor,car});
 await expect.poll(()=>page.evaluate(actor=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(actor);
  return {decision:p?.decisionMaker,stay:p?.flags?.kindaStayInSamePlace,range:p?.flags?.ignoreWeaponRange};
 },actor)).toEqual({decision:seated.expected,stay:true,range:true});
});
