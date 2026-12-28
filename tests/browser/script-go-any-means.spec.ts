import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {goToPointCircled} from '../../src/simulation/nativeScriptedPedTasks';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const op=scmOpcode('TASK_GO_TO_COORD_ANY_MEANS');
async function stage(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {ped:m.peds.create(4,18,{x:2485,y:-1732.25,z:g.sim.player.position.y}) as number,
   car:m.vehicles.create(400,{x:2481,y:-1732.25,z:-100},90) as number};
 });
 await page.waitForFunction(({ped,car})=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(car),p=m.peds.entity(ped);
  return c?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(c)&&
   p?.vehicleScanner?.entities[0]===c&&p.groundContactDue&&!p.collisionWait;
 },ids,{timeout:15000});
 return ids;
}

test('0603 walks past an unavailable vehicle, boards when eligible and exits to walk the last metres',async({page})=>{
 test.setTimeout(90000);
 const ids=await stage(page);
 const goal={x:2423,y:-1732.25,z:13};
 const args={...ids,op,goal};
 const read=()=>page.evaluate(({ped,car,op,goal})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car);
  const entity=m.peds.entity(ped),o=entity?.order,d=g.scriptCars().missions.get(c);
  const pos=entity&&w.pedPosition(ped),at=w.vehiclePosition(car),focus=g.sim.worldFocus;
  const far=Math.hypot(focus.x-at.x,focus.y-at.z,focus.z+at.y)>=c.activeRadius;
  return {pos,far,stopped:m.world.scriptVehicleStill(c),sides:o?.targetSides,rounding:o?.carRoute?.car===c,status:w.scriptTaskStatus(ped,op),order:o?.kind,move:o?.moveState,selected:o?.vehicle,
   driver:m.peds.driverOf(car)===ped,inCar:m.peds.rideOf(ped)?.vehicle===car,cruise:d?.cruise,mode:d?.kind,style:d?.style,target:d?.goal.x,
   distance:pos?Math.hypot(pos.x-goal.x,pos.y-goal.y):undefined,x:at.x,
   errors:[...m.snapshot().skipped,...m.gaveUp,...g.state().subsystemFaults]};
 },args);
 await page.evaluate(({ped,op,goal})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'goToCoordAnyMeans',...goal,speed:4,vehicle:-1},op);
 },args);
 await expect.poll(read).toMatchObject({status:1,order:'followNodeRoute',move:4,inCar:false});
 await page.evaluate(({car})=>(window as any).__game.missionForProfiling().vehicles.markNoLongerNeeded(car),ids);
 let previous='',board=false,drove=false,exited=false,walk=false,sides=0,rounded=false;
 await expect.poll(async()=>{
  const state=await read(),key=JSON.stringify([state.order,state.inCar,state.mode,state.status]);
  if(key!==previous){console.log('0603',JSON.stringify(state));previous=key;}
  if(state.selected===ids.car&&state.order==='enterCar')board=true;
  if(state.driver&&state.inCar&&state.target===goal.x&&state.style===0&&state.cruise>0&&state.x<2475)drove=true;
  if(drove&&!state.inCar&&state.distance!==undefined){
   if(state.stopped&&state.far)exited=true;
   if(state.order==='goToPoint'&&state.move===4){
    walk=true;
    if(state.rounding){rounded=true;sides=state.sides;}
   }
  }
  // The SUV can stop over the target. In that case the actor has to round it
  // and cross both axes before HasCircledTarget can finish the final approach.
  const circled=rounded&&state.pos&&goToPointCircled({targetSides:sides},goal.x-state.pos.x,state.pos.y-goal.y,state.pos.z-goal.z);
  const arrived=state.distance!==undefined&&(state.distance<.55||circled);
  return {board,drove,exited,walk,finished:state.status===7,arrived,errors:state.errors};
 },{timeout:55000,intervals:[100]}).toEqual({board:true,drove:true,exited:true,walk:true,finished:true,arrived:true,errors:[]});
});
