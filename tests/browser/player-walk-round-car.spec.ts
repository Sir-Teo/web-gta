import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function parkedCar(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.placePlayer(2486,g.groundAt(2486,1732.25,20)+.025,1732.25);
  return m.vehicles.create(400,{x:2480,y:-1732.25,z:-100},90) as number;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(h);
  return v?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(v)&&g.sim.player.grounded;
 },car,{timeout:10000});
 return car;
}

const op=scmOpcode('TASK_GO_TO_COORD_ANY_MEANS');
const goal={x:2474,y:-1732.25,z:13};

test('a short player 0603 leg walks around a parked car without trying its seat',async({page})=>{
 const car=await parkedCar(page);
 await page.evaluate(({car,goal,op})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.setPlayerControl(0,false);
  m.vehicles.markNoLongerNeeded(car);
  w.givePedScriptedTask(1,{kind:'goToCoordAnyMeans',...goal,speed:4,vehicle:-1},op);
 },{car,goal,op});
 let detour=false,entry=false,logAt=0;
 await expect.poll(async()=>{
  const s=await page.evaluate(({op,goal})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
   return {t:g.gameTimeMs(),p,entry:g.carEntry().active||!!w.pedVehicle(1),status:w.scriptTaskStatus(1,op),
    distance:Math.hypot(p.x-goal.x,p.y-goal.y),errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  },{op,goal});
  if(s.t>=logAt||s.status===7){console.log('CJ short leg',JSON.stringify(s));logAt=s.t+2000;}
  if(Math.abs(s.p.x-2480)<1&&Math.abs(s.p.y-goal.y)>1)detour=true;
  entry||=s.entry;
  return {detour,entry,arrived:s.distance<.6,status:s.status,errors:s.errors};
 },{intervals:[100],timeout:20000}).toEqual({detour:true,entry:false,arrived:true,status:7,errors:[]});
});

test('a short player 0603 leg drops its detour when the parked car changes area',async({page})=>{
 const car=await parkedCar(page);
 const result=await page.evaluate(async({car,goal,op})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car);
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(1,{kind:'goToCoordAnyMeans',...goal,speed:4,vehicle:-1},op);
  const start=g.gameTimeMs();
  let hiddenAt,midpoint;
  while(g.gameTimeMs()-start<15000){
   await new Promise(resolve=>requestAnimationFrame(resolve));
   const p=w.pedPosition(1),lateral=Math.abs(p.y-goal.y);
   // Wait for CJ to start taking the corner so the vehicle route is already cached.
   if(!hiddenAt&&p.x>2484&&lateral>.2){
    hiddenAt={x:p.x,lateral,enabled:v.car.body.isEnabled()};
    w.setVehicleAreaVisible(car,1);
   }
   if(!midpoint&&p.x<=2480)midpoint={x:p.x,lateral,enabled:v.car.body.isEnabled(),area:v.areaCode};
   if(w.scriptTaskStatus(1,op)===7)break;
  }
  const p=w.pedPosition(1);
  return {hiddenAt,midpoint,status:w.scriptTaskStatus(1,op),distance:Math.hypot(p.x-goal.x,p.y-goal.y),
   errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{car,goal,op});
 console.log('CJ area change',JSON.stringify(result));
 expect(result.hiddenAt?.enabled).toBe(true);
 expect(result.midpoint).toMatchObject({enabled:false,area:1});
 expect(result.midpoint?.lateral).toBeLessThan(.75);
 expect(result.status).toBe(7);
 expect(result.distance).toBeLessThan(.6);
 expect(result.errors).toEqual([]);
});
