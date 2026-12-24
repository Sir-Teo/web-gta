import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// The last Sabre has the assignment reversed. The driver shoots and the
// passenger owns the left escort task. Keep the actual mission bytecode.
test('FARLIE4 passenger directs the final Sabre while its driver uses the drive-by task',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,-1896,729,45);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.groundAt(-1892.65,-745.04,48)!==null;
 });
 const lead=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(410,{x:-1896,y:729,z:-100},168));
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(h);
  return c?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(c);
 },lead);
 const ids=await page.evaluate(async lead=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  r.world.warpPedIntoCar(1,lead);
  const b=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Original decision maker and the spawn through the live-target branch.
  const space=new Uint8Array([...b.slice(1472626,1472633),...b.slice(1478201,1478449),0x4e,0]);
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(34*4,lead,true);
  while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
  const local=(i:number)=>t.locals.getInt32(i*4,true);
  return {lead,car:local(165),shooter:local(153),passenger:local(154),created:local(160)};
 },lead);
 const read=()=>page.evaluate(({lead,car,passenger,shooter})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(car),v=m.vehicles.entity(lead);
  const a=c&&g.scriptCars().missions.get(c);
  return {p:c&&m.vehicles.positionOf(car),goal:m.vehicles.positionOf(lead),driver:c&&w.vehicleDriver(car),
   seat:m.peds.rideOf(passenger)?.seat,style:a?.style,speed:a?.cruise,kind:a?.kind,side:a?.escort,target:a?.target===v,
   gun:w.scriptTaskStatus(shooter,0x713),escort:w.scriptTaskStatus(passenger,0x6e1),errors:m.gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
 },ids);
 const start=await read();
 console.log('Sabre',ids,JSON.stringify(start));
 expect(ids.created).toBe(1);
 const expected={driver:ids.shooter,seat:0,style:2,speed:100,side:'left',target:true,gun:1,escort:1,errors:[],skipped:[],faults:[]};
 await expect.poll(read,{timeout:3500}).toMatchObject(expected);
 await expect.poll(async()=>{
  const {p}=await read();
  return Math.hypot(p.x-start.p.x,p.y-start.p.y);
 },{timeout:10000}).toBeGreaterThan(4);
 const moved=await read();
 console.log('moving',JSON.stringify(moved));
 expect(moved).toMatchObject(expected);
 expect(Math.hypot(moved.p.x-moved.goal.x,moved.p.y-moved.goal.y)).toBeLessThan(Math.hypot(start.p.x-start.goal.x,start.p.y-start.goal.y));
});
