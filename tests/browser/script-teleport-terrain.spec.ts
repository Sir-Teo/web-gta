import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('scripted transfers preserve the authored height and release as soon as the destination collision is ready',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const state=(window as any).__game.state();
  return state.player.grounded&&!state.terrainHold&&state.following?.pending===null;
 },undefined,{timeout:45000});
 const spots=[
  {x:2165.185,y:1692.317,z:9.82}, // CASINO6, fractionally below the loaded pavement.
  {x:2091.2,y:-1788,z:17}, // An explicit drop above the Idlewood pavement.
 ];
 for(const spot of spots){
  const transfer=await page.evaluate(spot=>new Promise(resolve=>{
   const g=(window as any).__game,world=g.missionForProfiling().runtime.world;
   const before=g.state().following.supportOverrides;
   world.setPedCoordinates(1,spot.x,spot.y,spot.z);
   const initial={hold:g.sceneForProfiling().terrainPause,grounded:g.sim.player.grounded};
   let retried=false;
   const started=performance.now();
   const sample=()=>{
    const state=g.sceneForProfiling();
    retried||=state.pendingFollowing;
    if(state.terrainPause&&performance.now()-started<30000){requestAnimationFrame(sample);return;}
    resolve({initial,retried,held:state.terrainPause,releasedHeight:g.sim.player.position.y,
     floor:g.groundAt(spot.x,-spot.y,spot.z+1),overrides:g.state().following.supportOverrides-before});
   };
   requestAnimationFrame(sample);
  }),spot);
  expect(transfer).toMatchObject({initial:{hold:true,grounded:false},retried:false,held:false,overrides:0});
  const pose=transfer as {releasedHeight:number;floor:number|null};
  expect(pose.releasedHeight).toBeCloseTo(spot.z,2);
  expect(pose.floor).not.toBeNull();
  await page.waitForFunction(({spot,floor})=>{
   const g=(window as any).__game,s=g.state(),p=s.player.position;
   return s.player.grounded&&Math.hypot(p.x-spot.x,p.z+spot.y)<1&&Math.abs(p.y-floor)<.15;
  },{spot,floor:pose.floor!},{timeout:20000});
 }
 expect(errors).toEqual([]);
});

test('a no-offset teleport keeps the model origin at the resolved ground while collision loads',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.player.grounded&&!s.terrainHold&&s.following?.pending===null;
 },undefined,{timeout:45000});

 const target={x:2091.2,y:-1788};
 const transfer=await page.evaluate(async({x,y})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const before=g.groundAt(x,-y,1000);
  w.freezePedPosition(1,true);
  w.setPedCoordinatesNoOffset(1,x,y,-100);
  const held=g.sceneForProfiling().terrainPause,initial=w.pedPosition(1),deadline=performance.now()+30000;
  while(g.sceneForProfiling().terrainPause&&performance.now()<deadline)await new Promise(requestAnimationFrame);
  const released=w.pedPosition(1),floor=g.groundAt(x,-y,1000);
  return {before,held,initial,released,floor,feet:g.sim.player.position.y,stillHeld:g.sceneForProfiling().terrainPause};
 },target);
 expect(transfer).toMatchObject({before:null,held:true,initial:{...target,z:20},stillHeld:false});
 expect(transfer.floor).not.toBeNull();
 expect(transfer.released.z).toBeCloseTo(transfer.floor,3);
 expect(transfer.feet).toBeCloseTo(transfer.floor-1,3);

 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.freezePedPosition(1,false));
 await page.waitForFunction(({x,y,floor})=>{
  const s=(window as any).__game.state(),p=s.player.position;
  return s.player.grounded&&Math.hypot(p.x-x,p.z+y)<1&&Math.abs(p.y-floor)<.15;
 },{...target,floor:transfer.floor},{timeout:12000});
});

test('a frozen mission pedestrian keeps the scripted origin and clears an overlapping floor on release',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 const target=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const x=2502,y=-1687,floor=g.groundAt(x,-y,1000);
  const ped=m.peds.create(8,'FAM1',{x,y,z:floor});
  return {x,y,floor,ped};
 });
 expect(target.floor).not.toBeNull();
 await page.waitForFunction(handle=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(handle);
  return p&&!p.collisionWait;
 },target.ped,{timeout:30000});

 const initial=await page.evaluate(({x,y,floor,ped})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'standStill',time:10000},0x05ba);
  w.freezePedPosition(ped,true);
  w.setPedCoordinatesNoOffset(ped,x,y,floor);
  return w.pedPosition(ped);
 },target);
 expect(initial.z).toBeCloseTo(target.floor,4);
 await page.evaluate(async()=>{for(let frames=0;frames<5;frames++)await new Promise(requestAnimationFrame);});
 const held=await page.evaluate(handle=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(handle);
  return {origin:m.runtime.world.pedPosition(handle),frozen:p.frozen,order:p.order?.kind,usesDefaultOrder:p.order?.isDefault===true};
 },target.ped);
 expect(held).toMatchObject({frozen:true,order:'standStill',usesDefaultOrder:false});
 expect(held.origin.z).toBeCloseTo(target.floor,3);

 await page.evaluate(handle=>(window as any).__game.missionForProfiling().runtime.world.freezePedPosition(handle,false),target.ped);
 await expect.poll(()=>page.evaluate(({ped,floor})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(ped);
  return Math.abs(p.actor.player.position.y-floor);
 },target),{timeout:6000}).toBeLessThan(.15);
 const retainedOrder=await page.evaluate(handle=>(window as any).__game.missionForProfiling().peds.entity(handle).order,target.ped);
 expect(retainedOrder.kind).toBe('standStill');
 expect(retainedOrder.isDefault).not.toBe(true);
});

test('a mission pedestrian resolves deferred ground at its new scene before settling',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.player.grounded&&!s.terrainHold&&s.following?.pending===null;
 },undefined,{timeout:45000});
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  return m.peds.create(8,'FAM1',{x:p.x+5,y:-p.z,z:p.y});
 });
 await page.waitForFunction(handle=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(handle);
  return p&&!p.collisionWait;
 },ped,{timeout:30000});

 const target={x:-2244.669,y:132.167};
 const pending=await page.evaluate(({ped,x,y})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const localGround=g.groundAt(x,-y,1000);
  w.freezePedPosition(ped,true);
  w.setPedCoordinatesNoOffset(ped,x,y,-100);
  w.setPedCoordinates(1,x+5,y,34.61828);
  return {localGround,origin:w.pedPosition(ped)};
 },{ped,...target});
 expect(pending).toEqual({localGround:null,origin:{...target,z:20}});
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game;
  return !g.sceneForProfiling().terrainPause&&g.groundAt(x,-y,1000)>30;
 },target,{timeout:45000});
 const released=await page.evaluate(({ped,x,y})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const held=w.pedPosition(ped),floor=g.groundAt(x,-y,1000);
  w.freezePedPosition(ped,false);
  return {held,floor};
 },{ped,...target});
 expect(released.held.z).toBeCloseTo(20,3);
 await expect.poll(()=>page.evaluate(({ped,x,y,floor})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(ped);
  const feet=p.actor.player.position;
  return !p.collisionWait&&Math.hypot(feet.x-x,feet.z+y)<.5&&Math.abs(feet.y-floor)<.15;
 },{ped,...target,floor:released.floor}),{timeout:12000}).toBe(true);

 // A later authored height replaces the previous destination even while the character is frozen.
 const replacement=await page.evaluate(async({ped,x,y,floor})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.freezePedPosition(ped,true);
  w.setPedCoordinatesNoOffset(ped,2502,-1687,-100);
  w.setPedCoordinates(ped,x,y,floor+.5);
  for(let frames=0;frames<5;frames++)await new Promise(requestAnimationFrame);
  return {origin:w.pedPosition(ped),waiting:!!m.peds.entity(ped).collisionWait};
 },{ped,...target,floor:released.floor});
 expect(replacement.waiting).toBe(false);
 expect(replacement.origin.z).toBeCloseTo(released.floor+1.5,3);
});

/** SET_CHAR_COORDINATES on the player to a place whose terrain is not streamed yet (INTRO2 and every mission warp):
 * the player waits where the script put him until the window comes in, and then stands on the ground there, rather
 * than falling for the jump allowance first and landing below it. */
test('a script teleport far away holds the player until the ground is in, and he stands on it',async({page})=>{
 test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 // In front of the Idlewood barber's, 430 units from Grove Street, at the door's step (12.66).
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2074,-1793.9,12.66));
 const player=()=>page.evaluate(()=>{const s=(window as any).__game.state();return {y:s.player.position.y,grounded:s.player.grounded,hold:s.terrainHold};});
 // Held where it was put while the window is on its way.
 expect((await player()).hold).toBe(true);expect((await player()).y).toBeCloseTo(12.66,2);
 const ground=()=>page.evaluate(()=>(window as any).__game.groundAt(2074,1793.9,20));
 await expect.poll(async()=>(await player()).hold===false&&(await ground())!==null,{timeout:200000,intervals:[1000]}).toBe(true);
 await page.waitForTimeout(3000);
 // On the ground under the point, not under it.
 const landed=await player(),under=await ground();
 expect(landed.grounded).toBe(true);expect(under).toBeGreaterThan(11.5);expect(Math.abs(landed.y-under)).toBeLessThan(.3);
 expect(errors).toEqual([]);
});

test('a mission car and bike settle on the actual terrain window after a remote CREATE_CAR',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const starts=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const spots=[{model:492,x:2074,y:-1793.9},{model:461,x:2070,y:-1793.9}];
  const handles=spots.map(({model,x,y})=>w.createCar(model,x,y,-100));
  await Promise.all(handles.map(handle=>m.vehicles.whenSettled(handle)));
  return spots.map(({x,y},i)=>({handle:handles[i],loaded:g.sim.collisionLoaded(x,-y),z:m.vehicles.positionOf(handles[i]).z,waiting:w.vehicleIsWaitingForWorldCollision(handles[i])}));
 });
 for(const vehicle of starts){expect(vehicle.loaded).toBe(false);expect(vehicle.waiting).toBe(true);expect(vehicle.z).toBeGreaterThanOrEqual(20);}
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2074,-1787,12.66));
 await page.waitForFunction(starts=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return starts.every(({handle,z})=>{
   const p=m.vehicles.positionOf(handle),floor=g.groundAt(p.x,-p.y,1000);
   return g.sim.collisionLoaded(p.x,-p.y)&&!w.vehicleIsWaitingForWorldCollision(handle)&&floor!==null&&Math.abs(p.z-(floor+z-20))<1;
  });
 },starts,{timeout:90000});
 expect(errors).toEqual([]);
});
