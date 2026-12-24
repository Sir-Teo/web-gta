import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('Cleaning the Hood assigns a door to a character through spawn, boarding and exit',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const p=w.pedPosition(1),at={x:p.x+3,y:p.y,z:p.z-1};
  const ped=m.peds.create(8,'FAM1',at),bike=m.vehicles.create(481,{...at,x:at.x+3},0);
  w.setPedHasUsedEntryExit(ped,2169.72,-1673.14,20);
  const pending={name:w.getNameOfEntryExitCharUsed(ped),area:w.pedAreaCode(ped)};
  w.setPedHasUsedEntryExit(1,2244.47,-1665.36,8);
  return {bike,ped,at,pending};
 });
 expect(made.pending).toEqual({name:'LACRAK',area:5});
 const {bike,ped,at}=made;
 const ready=()=>page.waitForFunction(({bike,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(ped)&&!!m.vehicles.entity(bike);
 },{bike,ped},{timeout:30000});
 const read=()=>page.evaluate(ped=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const info=(id:number)=>({name:w.getNameOfEntryExitCharUsed(id),area:w.pedAreaCode(id),...w.getPositionOfEntryExitCharUsed(id)});
  return {player:info(1),npc:info(ped),body:m.peds.entity(ped).areaCode,stack:g.entryExits().stack.map((d:any)=>d.name)};
 },ped);
 await ready();
 const first=await read();
 expect(first.npc).toEqual({name:'LACRAK',area:5,x:expect.closeTo(2168.34),y:expect.closeTo(-1673.57),z:expect.closeTo(15.1977),heading:expect.closeTo(-135*Math.PI/180)});
 expect(first.body).toBe(5);
 expect(first.player).toMatchObject({name:'CSCHP',area:15});
 expect(first.stack).toEqual(['CSCHP']);
 await page.evaluate(({ped,bike})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(ped,bike),{ped,bike});
 await ready();
 expect((await read()).npc).toEqual(first.npc);
 await page.evaluate(({ped,at})=>(window as any).__game.missionForProfiling().runtime.world.warpPedFromCarToCoord(ped,at.x,at.y,at.z),{ped,at});
 await ready();
 expect(await read()).toEqual(first);
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.setPedHasUsedEntryExit(ped,2244.47,-1665.36,8),ped);
 expect((await read()).npc).toEqual(first.player);
 await page.evaluate(ped=>(window as any).__game.missionForProfiling().runtime.world.setPedHasUsedEntryExit(ped,9000,9000,1),ped);
 expect(await read()).toEqual({...first,body:0,npc:{area:0,name:'',x:0,y:0,z:0,heading:0}});
 expect(errors).toEqual([]);
});

test('an actor from another area cannot block a walk through the same coordinates',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const h=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return m.peds.create(8,'FAM1',{x:p.x+2,y:p.y,z:p.z-1});
 });
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.actor.player.grounded&&!p.collisionWait;
 },h);
 const state=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(h);
  const at=p.body.translation();
  const path=g.sim.world.castShape({x:at.x-2,y:at.y,z:at.z},{x:0,y:0,z:0,w:1},{x:4,y:0,z:0},
   new g.RAPIER.Capsule(.6,.3),0,1,true,undefined,undefined,undefined,undefined,(c:any)=>c.handle===p.collider.handle);
  return {area:m.runtime.world.pedAreaCode(h),visible:p.view.root.visible,blocks:!!path};
 },h);
 const area=(area:number)=>page.evaluate(({h,area})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezePedPosition(h,true);
  w.setPedAreaVisible(h,area);
 },{h,area});
 await area(0);
 await expect.poll(state).toEqual({area:0,visible:true,blocks:true});
 await area(5);
 await expect.poll(state).toEqual({area:5,visible:false,blocks:false});
 await area(13);
 await expect.poll(state).toEqual({area:13,visible:true,blocks:true});
 // A visibility change alone is separate from SET_CHAR_COLLISION.
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setPedVisible(h,false),h);
 await expect.poll(state).toEqual({area:13,visible:false,blocks:true});
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedVisible(h,true);
  w.setPedCollision(h,false);
 },h);
 await area(5);
 await expect.poll(state).toEqual({area:5,visible:false,blocks:false});
 await area(0);
 await expect.poll(state).toEqual({area:0,visible:true,blocks:false});
});

test('recording the casino entrance on the street preserves outdoor lighting',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.player.grounded&&!s.terrainHold&&s.lighting.area===0&&s.fadeAlpha===0;
 });
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const light=()=>g.state().lighting.extraColour;
  const before=light();
  // Both HEIST2 and HEIST3 issue this after SET_AREA_VISIBLE 0.
  w.setPedHasUsedEntryExit(1,2016.422,1017.102,10);
  const stack=g.entryExits().stack;
  return {before,after:light(),area:m.runtime.game.currentArea,door:w.getNameOfEntryExitCharUsed(1),
   recorded:stack.at(-1)?.name,sky:stack.at(-1)?.skyColor};
 });
 expect(result.area).toBe(0);
 expect(result.sky).toBe(16);
 expect(result.door).toBeTruthy();
 expect(result.door).toBe(result.recorded);
 expect(result.after).toEqual(result.before);
});

test('casino staff keep their interior when the script records the door from the street',async({page})=>{
 test.setTimeout(95000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:70000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2030.108,1007.929,9.852));
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&g.sim.player.position.x>2020;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  // HEIST5 restores the exterior before recording the Four Dragons entrance.
  w.setPedHasUsedEntryExit(1,2016.422,1017.102,10);
 });
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const actors=m.peds.handles.flatMap((h:number)=>{
   const p=m.peds.entity(h);
   if(!p||![263,163,164].includes(m.peds.modelOf(h)))return [];
   const q=w.pedPosition(h);
   return [{model:m.peds.modelOf(h),z:q.z,area:w.pedAreaCode(h),outside:p.outsideArea,active:p.body?.isEnabled()}];
  });
  return {actors,visible:r.game.currentArea,door:w.getNameOfEntryExitCharUsed(1),area:w.pedAreaCode(1),faults:g.state().subsystemFaults};
 });
 await expect.poll(async()=>(await read()).actors.length,{timeout:9000}).toBe(5);
 const start=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>2100,start);
 const state=await read();
 expect(state).toMatchObject({visible:0,area:10,door:'TRICAS',faults:[]});
 expect(state.actors).toHaveLength(5);
 for(const actor of state.actors){
  expect(actor).toMatchObject({area:10,outside:true,active:false});
  expect(actor.z).toBeGreaterThan(991);
 }
 // A nearby outdoor placement shares the same door history and still needs street collision.
 const street=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,w=r.world;
  const sequence=r.game.sequences.open();
  r.game.sequences.addTaskToActiveSequence({kind:'standStill',time:2000});r.game.sequences.close(sequence);
  const point=w.addAttractor(2034,1007.929,9.852,0,0,sequence);
  return w.createCharAtAttractor(4,'MALE01',point,0x643) as number;
 });
 await expect.poll(()=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(h);
  return p&&{area:m.runtime.world.pedAreaCode(h),active:p.body.isEnabled()};
 },street)).toEqual({area:0,active:true});
 expect(errors).toEqual([]);
});
