import {expect,test} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {boardStreetRecruits} from './seatedGroup';

for(const [timing,title] of [
 ['pending','camera.scm can direct a street follower who is still getting out of CJ’s car'],
 ['early','a script can give a passenger a foot task one frame before CJ gets out'],
 ['seated','a primary foot task gets one street follower out while CJ remains seated'],
] as const)test(title,async({page})=>{
 test.setTimeout(90000);
 const {mission,boarded,start,vehicle}=await boardStreetRecruits(page,{missionFirst:true});
 const issued=await page.evaluate(async timing=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const src='/src/assets/scm.ts',{decodeScmInstruction}=await import(/* @vite-ignore */ src);
  // Run camera.scm's original GET_GROUP_MEMBER and TASK_GOTO_CHAR_OFFSET
  // for its last formation slot. Skip the surrounding camera UI and branches.
  const bytes=m.streamedFiles.get('camera') as Uint8Array;
  const get=decodeScmInstruction(bytes,1408),go=decodeScmInstruction(bytes,1483);
  if(get.name!=='GET_GROUP_MEMBER'||go.name!=='TASK_GOTO_CHAR_OFFSET')throw new Error('Unexpected camera.scm instructions');
  const code=new Uint8Array([...bytes.subarray(get.offset,get.end),...bytes.subarray(go.offset,go.end),0x4e,0]);
  const crowd=g.pedestrians(),give=crowd.giveOrder;
  g.cameraOrders=[];
  crowd.giveOrder=function(ped:Pedestrian,order:any){
   if(order.kind==='gotoPed')g.cameraOrders.push({id:ped.id,target:order.target,offset:order.offset});
   return give.call(this,ped,order);
  };
  // The camera script requires CJ on foot. In that case slot 2 has at least
  // 1250 ms left to exit. The other cases exercise the same opcodes directly.
  const entry=g.carEntry();
  const getOut=()=>{entry.abandon();entry.stepPassengers(1/60);};
  if(timing==='pending')getOut();
  const {thread}=r.start(0,[],{space:code});
  thread.locals.setInt32(6*4,2,true);
  thread.locals.setFloat32(14*4,-25,true);
  thread.locals.setFloat32(15*4,3.2,true);
  thread.run(g.gameTimeMs(),100,1);
  const member=thread.locals.getInt32(8*4,true);
  const status={member,driverOut:w.pedIsOnFoot(1),car:w.pedVehicle(member),task:w.scriptTaskStatus(member,go.opcode)};
  if(timing==='early'){
   const frame=g.gameFrame();
   while(g.gameFrame()===frame)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   getOut();
  }
  return {...status,at:g.gameTimeMs()};
 },timing);
 expect(issued).toMatchObject({member:boarded.rear,driverOut:timing==='pending',car:vehicle});
 expect(issued.task).not.toBe(7);
 // Wait past both exit deadlines to catch a second restoration or a lost handle.
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()>at+2200,issued.at,{timeout:12000});
 const result=await page.evaluate(({rear,vehicle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,group=w.getPlayerGroup();
  const ped=m.peds.entity(rear);
  return {id:ped?.id,mission:!!ped?.mission,health:w.pedHealth(rear),walking:w.pedIsOnFoot(rear),
   driverOut:w.pedIsOnFoot(1),riders:g.carEntry().recruitedPassengers().length,front:w.pedInPassengerSeat(vehicle,0),
   slots:[0,1,2].map(i=>w.groupMember(group,i)),size:w.groupSize(group).members,member:w.pedIsInGroup(rear,group),
   street:g.pedestrians().streetGroupMembers().map((p:Pedestrian)=>p.id).sort(),
   seat:w.pedInPassengerSeat(vehicle,1),orders:g.cameraOrders,faults:g.state().subsystemFaults};
 },{rear:boarded.rear,vehicle});
 const seated=timing==='seated';
 expect(result).toMatchObject({id:start.ids[1],mission:false,health:67,walking:true,member:true,
  driverOut:!seated,riders:seated?1:0,front:seated?boarded.front:-1,
  slots:[mission,boarded.front,boarded.rear],size:3,street:seated?[start.ids[1]]:[...start.ids].sort(),seat:-1,faults:[]});
 expect(result.orders).toHaveLength(1);
 expect(result.orders[0]).toMatchObject({id:start.ids[1],target:1});
 expect(result.orders[0].offset.radius).toBeCloseTo(3.2);
 expect(result.orders[0].offset.angle).toBeCloseTo(-25*Math.PI/180);
});
