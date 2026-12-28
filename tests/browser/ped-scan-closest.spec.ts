import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('the closest passenger blocks a wander node and keeps the sitter’s attention on exit',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),x=2494,y=-1680,z=g.groundAt(x,-y,30);
  if(z===null)throw Error('Missing Grove Street ground');
  const vehicle=async(dx:number)=>{
   const id=m.vehicles.create(400,{x:x+dx,y,z},0);
   await m.vehicles.whenSettled(id);
   m.runtime.world.freezeVehiclePosition(id,true);
   return id;
  };
  // The empty vehicle is closer to the observer but cannot cover the western node.
  const car=await vehicle(-3.5),empty=await vehicle(2.8);
  const rider=m.peds.createInCar(4,'MALE01',car,0);
  const sitter=m.peds.create(4,'MALE01',{x,y,z});
  const other=m.peds.create(4,'MALE01',{x:x-2,y:y+5,z});
  return {x,y,z,car,empty,rider,sitter,other};
 });
 await page.waitForFunction(({rider,sitter,other})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(rider)?.rider&&[sitter,other].every(id=>m.peds.entity(id)?.pedScanner&&!m.peds.entity(id).collisionWait);
 },ids);
 await page.evaluate(({sitter,other})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezePedPosition(other,true);
  w.setCharHeading(sitter,90);
  w.givePedScriptedTask(sitter,{kind:'sitDown',time:30000},1712);
 },ids);
 await page.waitForFunction(({sitter,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(sitter);
  const key='script:'+m.vehicles.entity(car).car.body.handle+':0';
  return p.order?.phase==='idle'&&p.view.reactionName==='seat_idle'&&!!g.occupants().boneOf(key,5);
 },ids);
 const result=await page.evaluate(async({x,y,z,car,empty,sitter,rider,other})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const p=m.peds.entity(sitter),view=p.pedScanner,second=m.peds.entity(other);
  const frame=()=>new Promise(requestAnimationFrame);
  const old=view.references;
  while(view.references===old)await frame();
  const slots=view.references,ref=slots[0],seat=w.pedMatrix(rider).position,node={x:x-2.7,z:-y};
  const first={seat:ref?.body===m.peds.entity(rider),hidden:view.entities[0]===undefined,
   second:view.entities[1]===second,empty:p.vehicleScanner.entities[0]===m.vehicles.entity(empty),
   nodeDistance:Math.hypot(seat.x-node.x,seat.y+node.z),blocked:crowd.wanderNodeBlocked(p,node)};
  // CTaskSimpleSitIdle checks the forward dot before drawing its 25 percent target roll.
  const glance=(heading:number)=>{
   w.setCharHeading(sitter,heading);
   crowd.clearLookAt(p);
   let draws=0;
   crowd.trySeatLook(p,()=>{draws++;return 0;});
   return {draws,point:!!p.lookAt,tracking:!!p.trackedLook,blend:p.look?.blendMs};
  };
  const away=glance(270),toward=glance(90),look=p.trackedLook;
  const target=look?.position(),bone=g.occupants().boneOf('script:'+m.vehicles.entity(car).car.body.handle+':0',5);
  const seatError=target&&bone?Math.hypot(target.x-bone.x,target.y-bone.y,target.z-bone.z):null;
  // Leave the car to the south of the original node while the same glance is active.
  w.warpPedFromCarToCoord(rider,x-1.6,y-3,z);
  while(!m.peds.entity(rider)?.pedScanner)await frame();
  w.freezePedPosition(rider,true);
  const walker=m.peds.entity(rider),after=p.trackedLook?.position(),head=walker.view.headPosition();
  const exit={sameSlot:view.references===slots&&slots[0]===ref&&ref?.body===walker&&view.entities[0]===walker,
   sameLook:!!look&&p.trackedLook===look&&look.task===p.look,
   moved:after?Math.hypot(after.x-seat.x,after.z+seat.y):null,
   headError:after&&head?Math.hypot(after.x-head.x,after.y-head.y,after.z-head.z):null,
   blocked:crowd.wanderNodeBlocked(p,node)};
  // Slot one now covers the node. Destroying slot zero must leave a real hole until refresh.
  w.setPedCoordinates(other,x-1.8,y,z);
  w.deletePed(rider);
  const hole={missing:view.references[0]===undefined&&view.entities[0]===undefined,
   second:view.entities[1]===second,lost:!look?.position(),blocked:crowd.wanderNodeBlocked(p,node),glance:glance(90)};
  while(view.references===slots)await frame();
  const refreshed={first:view.entities[0]===second,blocked:crowd.wanderNodeBlocked(p,node),glance:glance(90)};
  // Let TASK_SIT_DOWN call the real look routine. Only control this sitter's three draws.
  crowd.clearLookAt(p);
  const start=g.gameTimeMs(),trySeatLook=crowd.trySeatLook;
  let automatic:{phase:string;tracking:boolean;duration:number}|undefined;
  crowd.trySeatLook=(ped:any,random:()=>number)=>{
   if(ped!==p)return trySeatLook.call(crowd,ped,random);
   let i=0;
   trySeatLook.call(crowd,p,()=>i++===1 ? .875 : 0);
   automatic={phase:p.order.phase,tracking:!!p.trackedLook,duration:Math.round(p.look.endTime-crowd.clock*1000)};
  };
  try{while(!automatic&&g.gameTimeMs()-start<1000)await frame();}
  finally{crowd.trySeatLook=trySeatLook;}
  const task=p.look;
  w.clearPedTasks(sitter);
  while(p.order?.phase==='idle')await frame();
  const fade={clip:p.view.reactionName,same:!!task&&p.look===task,blendingOut:task?.blendingOut,
   remaining:task&&Math.round(task.endTime-crowd.clock*1000)};
  return {first,away,toward,seatError,exit,hole,refreshed,automatic,fade};
 },ids);
 const body=JSON.stringify(result);
 console.log(body);
 await info.attach('closest-ped.json',{body,contentType:'application/json'});
 const fallback={draws:4,point:true,tracking:false,blend:750},tracking={draws:3,point:false,tracking:true,blend:750};
 expect(result.first.nodeDistance).toBeLessThan(2);
 expect(result.first).toMatchObject({seat:true,hidden:true,second:true,empty:true,blocked:true});
 expect(result.away).toEqual(fallback);
 expect(result.toward).toEqual(tracking);
 expect(result.seatError).toBeLessThan(.01);
 expect(result.exit).toMatchObject({sameSlot:true,sameLook:true,blocked:false});
 expect(result.exit.moved).toBeGreaterThan(2);
 expect(result.exit.headError).toBeLessThan(.01);
 expect(result.hole).toEqual({missing:true,second:true,lost:true,blocked:false,glance:fallback});
 expect(result.refreshed).toEqual({first:true,blocked:true,glance:tracking});
 expect(result.automatic).toEqual({phase:'idle',tracking:true,duration:7375});
 expect(result.fade).toMatchObject({clip:'seat_up',same:true,blendingOut:true});
 expect(result.fade.remaining).toBeGreaterThan(0);
 expect(result.fade.remaining).toBeLessThanOrEqual(750);
});
