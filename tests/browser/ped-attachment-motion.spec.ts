import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.beforeEach(async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
});

test('083D and 06AC copy linear motion from spinning objects and trucks for CJ and a gunner',async({page})=>{
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  return {truck:m.vehicles.create(478,{x:p.x+8,y:-p.z,z:p.y+6},0),ped:m.peds.create(4,'MALE01',{x:p.x+3,y:-p.z,z:p.y})};
 });
 await page.waitForFunction(({ped,truck})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.vehicles.entity(truck)&&!!m.peds.entity(ped);
 },ids);
 const result=await page.evaluate(async({ped,truck})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects,p=w.pedPosition(1);
  function read(h:number){
   // GET_CHAR_VELOCITY l0 → l1,l2,l3 and GET_CHAR_SPEED l0 → l4.
   const space=Uint8Array.of(0x3d,8,3,0,0,3,1,0,3,2,0,3,3,0,0xac,6,3,0,0,3,4,0,0x4e,0);
   const {thread}=r.start(0,[h],{space});
   if(thread.run(g.gameTimeMs(),20,0)!=='terminated')throw Error('Motion queries stalled');
   return [1,2,3,4].map(i=>thread.locals.getFloat32(i*4,true));
  }
  const box=o.create('cardboardbox',{x:p.x,y:p.y,z:p.z+1},{external:false,missionCleanup:false}).handle;
  o.setVelocity(box,{x:3,y:4,z:12});o.setTurnSpeed(box,{x:0,y:0,z:4});
  const mount=(h:number)=>w.attachPedToObject(h,box,{x:h===1?2:-2,y:1,z:1},0,0,0);
  mount(1);mount(ped);
  const object=[read(1),read(ped)];
  w.detachPedFromCar(1);w.detachPedFromCar(ped);
  const free=[read(1),read(ped)];
  w.freezeVehiclePosition(truck,true);
  w.setVehicleHeading(truck,0);
  w.attachPedToCar(ped,truck,{x:2,y:1,z:1},0,0,0);
  const end=performance.now()+10000;
  while(!m.peds.entity(ped)){
   if(performance.now()>end)throw Error('No gunner');
   await new Promise(requestAnimationFrame);
  }
  w.setVehicleForwardSpeed(truck,13);
  w.attachPedToCar(1,truck,{x:-2,y:1,z:1},0,0,0);
  const held=[read(1),read(ped)];
  // A write belongs to the ped, never the parent. Detach should keep it
  // through the rider → pedestrian replacement.
  w.setPedVelocity(ped,{x:0,y:.06,z:.08});
  const written=[read(1),read(ped)];
  w.detachPedFromCar(1);w.detachPedFromCar(ped);
  const releasedPlayer=read(1);
  while(!m.peds.entity(ped)){
   if(performance.now()>end)throw Error('No walking actor');
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  const released=[releasedPlayer,read(ped)];
  return {object,free,held,written,released,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Mount motion',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 for(const v of [...result.object,...result.free])expect(v).toEqual([3,4,12,13]);
 for(const v of result.held)v.forEach((n,i)=>expect(n).toBeCloseTo([0,13,0,13][i],4));
 for(const [cj,npc] of [result.written,result.released]){
  expect(cj).toEqual([0,13,0,13]);
  expect(npc).toEqual([0,3,4,5]);
 }
});

test('the drawn player and NPC use the same tilted object axes as offset commands',async({page})=>{
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const obj=m.runtime.game.objects.create('cardboardbox',{x:p.x,y:-p.z,z:p.y+2},{external:false,missionCleanup:false});
  return {box:obj.handle,ped:m.peds.create(4,'MALE01',{x:p.x+3,y:-p.z,z:p.y})};
 });
 await page.waitForFunction(({ped,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return !!g.scriptObjectViews()?.groupFor(box)&&!!m.peds.entity(ped)?.view?.root;
 },ids);
 const result=await page.evaluate(async({ped,box})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,o=m.runtime.game.objects;
  o.setRotation(box,22,-23,45);
  w.attachPedToObject(1,box,{x:-1,y:0,z:.5},3,0,0);
  w.attachPedToObject(ped,box,{x:1,y:0,z:.5},1,0,0);
  const sample=async()=>{
   const end=performance.now()+10000,frame=g.gameFrame();
   while(g.gameFrame()-frame<5){
    if(performance.now()>end)throw Error('No pose update');
    await new Promise(requestAnimationFrame);
   }
   return [1,ped].map(h=>{
    const root=(h===1?g.render().nativeCharacter:m.peds.entity(h).view).root;
    root.updateWorldMatrix(true,false);
    const e=root.matrixWorld.elements,pose=w.pedMatrix(h);
    const delta=(n:number,row:string,s=1)=>Math.hypot(pose[row].x-s*e[n],pose[row].y+s*e[n+2],pose[row].z-s*e[n+1]);
    return {right:delta(0,'right'),forward:delta(8,'forward',-1),up:delta(4,'up'),position:delta(12,'position'),tilted:pose.up.z};
   });
  };
  const first=await sample();
  o.setRotation(box,-15,37,98);
  const second=await sample();
  const immediate=[1,ped].map(h=>{w.setCharHeading(h,125);return {heading:w.pedHeading(h),up:w.pedMatrix(h).up.z};});
  w.detachPedFromCar(1);w.detachPedFromCar(ped);
  return {first,second,immediate,clear:[!g.sim.player.tilt,!m.peds.entity(ped).actor.player.tilt],faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Mount poses',JSON.stringify(result));
 expect(result).toMatchObject({clear:[true,true],faults:[]});
 for(const state of result.immediate){expect(state.heading).toBeCloseTo(125,4);expect(state.up).toBe(1);}
 for(const p of [...result.first,...result.second]){
  expect(p.tilted).toBeLessThan(.9);
  expect(Math.max(p.right,p.forward,p.up,p.position)).toBeLessThan(.001);
 }
});
