import {expect,test,type Page} from '@playwright/test';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.setTimeout(120000);
async function stage(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 return page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const heli=m.vehicles.create(417,{x:p.x,y:p.y,z:p.z+14},0);
  if(!await m.vehicles.whenSettled(heli))throw Error('Leviathan did not load');
  w.freezeVehiclePosition(heli,true);
  return heli as number;
 });
}

test('a Leviathan harness checks the pedestrian origin, carries an on-foot NPC and releases the same actor',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const ids=await page.evaluate(heli=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const pilot=w.createCharInsideCar(heli,4,'MALE01','driver');
  const ped=m.peds.create(4,'FAM1',{x:p.x+7,y:p.y,z:p.z});
  return {heli,pilot,ped};
 },await stage(page));
 await page.waitForFunction(({pilot,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(pilot)&&m.peds.entity(ped)?.actor.player.grounded;
 },ids);
 const result=await page.evaluate(async({heli,pilot,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,body=m.peds.entity(ped);
  const command=(op:number,...args:number[])=>{
   const space=Uint8Array.of(op&255,op>>8,3,0,0,...args,0x4e,0);
   const {thread}=r.start(0,[heli],{space});
   if(thread.run(g.gameTimeMs(),100,0)!=='terminated')throw Error('Winch command '+op);
   return thread.locals;
  };
  const grab=()=>{
   const locals=command(0x78b,3,1,0,3,2,0,3,3,0);
   return [4,8,12].map(i=>locals.getInt32(i,true));
  };
  const tick=()=>m.stepRopes(1/30);
  command(0x788,4,2);tick();
  const rope=m.ropes.winchRope(heli),hook=r.game.objects.at(rope.hook.handle);
  // Pay out enough line that each test position is inside the slack radius.
  rope.height=.05;tick();
  const probe=(handle:number,dz=0)=>{
   const p=w.pedPosition(handle);
   r.game.objects.setPosition(hook.handle,{...p,z:p.z+dz});
   tick();
   const end=rope.segments[31];
   return {load:grab(),gap:Math.hypot(end.x-p.x,end.y-p.y,end.z-p.z)};
  };
  const seated=probe(pilot),player=probe(1),outside=probe(ped,2.6),inside=probe(ped,2.4);
  const start=w.pedPosition(ped).z,info={model:hook.model,seated,player,outside,inside,
   initialHeight:rope.height,hookOffset:hook.position.z-start,collision:hook.usesCollision};
  if(inside.load[1]!==ped)return {info};
  // Let the game run with a wound rope. Require live motion, not just a handle on the winch.
  rope.height=.84;
  const frame=g.gameFrame();
  while(g.gameFrame()-frame<8)await new Promise(requestAnimationFrame);
  const lifted=w.pedPosition(ped).z;
  const carried={load:grab(),rise:lifted-start,same:m.peds.entity(ped)===body,driver:w.pedVehicle(pilot)};
  command(0x789);
  const released={load:grab(),delay:rope.pickupDelay,collision:hook.usesCollision};
  const until=g.gameFrame()+50;
  while(g.gameFrame()<until&&w.pedPosition(ped).z>lifted-1)await new Promise(requestAnimationFrame);
  return {info,carried,released,drop:lifted-w.pedPosition(ped).z,same:m.peds.entity(ped)===body,
   driver:w.pedVehicle(pilot),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },ids);
 console.log('Helicopter harness',JSON.stringify({ids,result}));
 const {info}=result,empty=[-1,-1,-1];
 expect(info.model).toBe('CJ_PLAYER_HARNESS');
 expect(info.seated).toEqual({load:empty,gap:0});
 expect(info.player).toEqual({load:empty,gap:0});
 expect(info.outside.load).toEqual(empty);
 expect(info.outside.gap).toBeCloseTo(2.6,4);
 expect(info.inside.gap).toBeCloseTo(2.4,4);
 expect(info.inside.load).toEqual([-1,ids.ped,-1]);
 expect(info.initialHeight).toBeCloseTo(.05,5);
 expect(info.hookOffset).toBeCloseTo(.95,4);
 expect(info.collision).toBe(false);
 expect(result.carried).toMatchObject({load:info.inside.load,same:true,driver:ids.heli});
 expect(result.carried!.rise).toBeGreaterThan(4);
 expect(result.released).toEqual({load:empty,delay:60,collision:true});
 expect(result.drop).toBeGreaterThan(.8);
 expect(result).toMatchObject({same:true,driver:ids.heli,faults:[]});
 expect(errors).toEqual([]);
});

test('a harness gives an ambient pedestrian a stable non-mission handle and frees the actor on helicopter deletion',async({page})=>{
 const result=await page.evaluate(async heli=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=g.sim.player.position;
  const ped=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   if(!g.pedestrians().spawnParkedDriver('MALE01',{x:p.x+6,y:p.y,z:p.z},0,undefined,undefined,resolve))
    reject(Error('Could not spawn a driver on foot'));
  });
  if(!ped)throw Error('Pedestrian did not publish');
  const unknown=m.peds.handleOf(ped)===undefined,ref=m.world.scriptPedCarried(ped).driveScan;
  const previous=ped.actor.player.tilt;
  const tick=()=>m.stepRopes(1/30);
  w.attachWinchToHeli(heli,2);tick();
  const rope=m.ropes.winchRope(heli),hook=rope.hook.handle;
  rope.height=.05;
  r.game.objects.setPosition(hook,m.world.scriptPedPosition(ped));
  tick();
  const load=w.grabEntityOnWinch(heli),handle=load.char;
  const same=handle>1&&m.peds.entity(handle)===ped;
  rope.height=.84;tick();
  const tilted=ped.actor.player.tilt!==previous;
  w.deleteVehicle(heli);
  return {unknown,load,same,retained:m.peds.handleOf(ped)===handle&&ref?.body===ped&&m.world.scriptPedCarried(ped).driveScan===ref,
   tilted,restored:ped.actor.player.tilt===previous,mission:!!ped.mission,
   retired:!m.ropes.winchRope(heli)&&!r.game.objects.exists(hook),faults:g.state().subsystemFaults};
 },await stage(page));
 console.log('Harness population handle',JSON.stringify(result));
 expect(result).toMatchObject({unknown:true,same:true,load:{vehicle:-1,object:-1},retained:true,
  tilted:true,restored:true,mission:false,retired:true,faults:[]});
});
