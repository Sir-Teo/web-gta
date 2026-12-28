import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const post={x:-1409.15,y:506.46,z:10.1953};
const command=(name:string,...args:number[])=>{
 const op=scmOpcode(name);
 return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
};

test('VEHICLE_DOES_PROVIDE_COVER controls fresh searches for a parked car on the carrier deck',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
  w.setPedCoordinates(1,x+9,y,z);w.givePedWeapon(1,22,34);w.setPedCurrentWeapon(1,22);
 },post);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,cj=g.sim.player;
  return Math.hypot(cj.position.x-x-9,cj.position.z+y)<.2&&cj.grounded&&!g.state().terrainHold&&g.pedestrians().playerHasNonMeleeWeapon();
 },post);
 // Spawn outside the 25 m admission radius so no scan can register the
 // vehicle before SCM changes its flag. Existing cover survives that command.
 const {guard,car}=await page.evaluate(at=>{
  const m=(window as any).__game.missionForProfiling();
  return {guard:m.peds.create(25,287,at) as number,car:m.vehicles.create(492,{...at,x:at.x-20}) as number};
 },post);
 await page.waitForFunction(({guard,car})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(guard)?.actor&&!!m.vehicles.entity(car);
 },{guard,car});
 const off=[...command('VEHICLE_DOES_PROVIDE_COVER',car,0),78,0];
 const on=[...command('VEHICLE_DOES_PROVIDE_COVER',car,1),78,0];
 const orders=[...command('SET_CHAR_KINDA_STAY_IN_SAME_PLACE',guard,1),
  ...command('TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING',guard,1,4,1200,0),78,0];
 const setup=await page.evaluate(({guard,car,off,post})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,crowd=g.pedestrians();
  const {thread}=r.start(0,[],{space:new Uint8Array(off)});
  thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
  w.setVehicleHeading(car,0);w.setVehicleCoordinates(car,post.x+4,post.y-1,post.z);
  w.freezeVehiclePosition(car,true);
  w.setCharHeading(guard,270);w.givePedWeapon(guard,31,300);
  w.setPedDecisionMaker(guard,r.game.decisionMakers.load(0,false));
  return {frame:crowd.coverFrame,key:'cover-car:'+m.vehicles.entity(car).car.body.handle};
 },{guard,car,off,post});
 await page.waitForFunction(({guard,setup})=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(guard);
  return g.gameTimeMs()>3200&&g.pedestrians().coverFrame>setup.frame+32&&p.weapon?.info.type===31&&p.actor.player.grounded;
 },{guard,setup});
 const result=await page.evaluate(async({guard,car,on,orders,key})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,crowd=g.pedestrians(),ped=m.peds.entity(guard);
  const {armedMoveRandom}=crowd;
  const point=()=>crowd.guardCover.points.find((p:any)=>p.key===key);
  const run=(code:number[])=>{
   const {thread}=r.start(0,[],{space:new Uint8Array(code)});
   thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
  };
  const until=async(ready:()=>boolean)=>{
   const deadline=performance.now()+7000;
   while(!ready()){
    if(performance.now()>deadline)throw new Error(JSON.stringify({points:crowd.guardCover.points,pos:w.vehiclePosition(car),frame:crowd.coverFrame,order:ped.order?.kind}));
    await new Promise(resolve=>requestAnimationFrame(resolve));
   }
  };
  const search=async()=>{
   let draws=0;
   crowd.armedMoveRandom=()=>draws++===0?1/65536:0;
   run(orders);
   await until(()=>draws>0&&ped.order?.postAttack);
   const cover=ped.order.postAttack.cover;
   const result={registered:!!point(),key:cover?.key,type:cover?.type,travel:cover?.travel&&{...cover.travel}};
   w.clearPedTasksImmediately(guard);
   return result;
  };
  try{
   const disabled=await search();
   run(on);
   await until(()=>!!point());
   return {disabled,enabled:await search()};
  }finally{crowd.armedMoveRandom=armedMoveRandom;}
 },{guard,car,on,orders,key:setup.key});
 expect(result.disabled.registered).toBe(false);
 expect(result.disabled.key).toBeUndefined();
 expect(result.enabled).toMatchObject({registered:true,key:setup.key,type:0});
 expect(result.enabled.travel.x).toBeGreaterThan(post.x+.5);
 expect(result.enabled.travel.x).toBeLessThan(post.x+4);
 expect(errors).toEqual([]);
});
