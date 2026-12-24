import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CPickups holds the script's pickups beside the world's own, so the browser's pickup world takes them too:
 * one made by the script is drawn, and walking into it tells the script it has been collected. */
test('the script can replace a pickup in one frame and observe the replacement being collected',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);

 const made=await page.evaluate(()=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),p=game.state().player.position;
  // Model 1242 is body armour; PICKUP_ONCE is type 3.
  const handle=mission.runtime.game.pickups.createPickup(1242,3,{x:p.x+2,y:-p.z,z:p.y+1});
  return {handle,collected:mission.runtime.game.pickups.hasBeenCollected(handle)};
 });
 expect(made.collected).toBe(false);

 const scripted=()=>page.evaluate(()=>(window as any).__game.state().pickups.scripted);
 await expect.poll(scripted,{timeout:45000}).toContainEqual({id:`script:${made.handle}`,drawn:true});

 // Removing and creating within one script step leaves the live count unchanged.
 const replacement=await page.evaluate(handle=>{
  const game=(window as any).__game,mission=game.missionForProfiling();
  const pickups=mission.runtime.game.pickups,p=game.state().player.position;
  const before=pickups.uncollectedCount;
  pickups.remove(handle);
  const newHandle=pickups.createPickup(1242,3,{x:p.x+4,y:-p.z,z:p.y+1});
  return {handle:newHandle,before,after:pickups.uncollectedCount};
 },made.handle);
 expect(replacement.after).toBe(replacement.before);
 await expect.poll(async()=>(await scripted()).filter(({id}:{id:string})=>id===`script:${made.handle}`||id===`script:${replacement.handle}`),{timeout:6000})
  .toEqual([{id:`script:${replacement.handle}`,drawn:true}]);

 await page.evaluate(handle=>{
  const game=(window as any).__game,{world,game:{pickups}}=game.missionForProfiling().runtime;
  const {x,y,z}=pickups.at(handle).position;
  const floor=game.groundAt(x,-y,z);
  if(floor===null)throw new Error('No ground beneath the replacement pickup.');
  world.setPedCoordinatesNoOffset(1,x,y,floor);
 },replacement.handle);
 await expect.poll(async()=>(await scripted()).some(({id}:{id:string})=>id===`script:${replacement.handle}`),{timeout:6000}).toBe(false);
 const collected=await page.evaluate(handle=>{
  const pickups=(window as any).__game.missionForProfiling().runtime.game.pickups;
  return [pickups.hasBeenCollected(handle),pickups.hasBeenCollected(handle)];
 },replacement.handle);
 expect(collected).toEqual([true,false]);
 expect(errors).toEqual([]);
});

test('a seated driver can collect a script bribe without taking an on-foot pickup',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().nativeCar?.occupied===false,undefined,{timeout:60000});
 await page.evaluate(()=>{
  const g=(window as any).__game,p=g.state().nativeCar.position;
  g.placePlayer(p.x-2.5,p.y-.5,p.z);g.turnPlayer(Math.PI/2);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded,undefined,{timeout:15000});
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>(window as any).__game.carEntry().seated,undefined,{timeout:30000});
 const [bribe,armour]=await page.evaluate(()=>{
  const g=(window as any).__game,{pickups}=g.missionForProfiling().runtime.game;
  const p=g.carEntry().car.car.body.translation(),point={x:p.x,y:-p.z,z:p.y};
  g.setWantedLevel(1);
  return [pickups.createPickup(1247,2,point),pickups.createPickup(1242,3,point)];
 });
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().wanted.level),{timeout:10000}).toBe(0);
 const status=await page.evaluate(([bribe,armour])=>{
  const g=(window as any).__game,{pickups}=g.missionForProfiling().runtime.game;
  return {seated:g.carEntry().seated,bribe:pickups.hasBeenCollected(bribe),armour:pickups.hasBeenCollected(armour),vest:g.sim.player.armour};
 },[bribe,armour]);
 expect(status).toEqual({seated:true,bribe:true,armour:false,vest:0});
 expect(errors).toEqual([]);
});

test('the INITIAL street bribe removes one star even when a live script also supplies it',async({page})=>{
 test.setTimeout(110000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // MAIN.SCM 251493. Allow both the read-ahead and live placements to stream.
 const setup=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const p={x:2296,y:-1696,z:14};
  const site=r.game.pickups.all.find((item:any)=>item.type===15&&item.position.x===p.x&&item.position.y===p.y&&item.position.z===p.z);
  if(!site)throw Error('Expected the live INITIAL bribe at PC 251493');
  r.world.setPedCoordinates(1,p.x+4,p.y,p.z-1);
  return {id:site.handle,bribes:r.game.stats.get(182)};
 });
 console.log('street bribe',setup);
 await page.waitForFunction(id=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold&&g.state().pickups.scripted.some((p:any)=>p.id==='script:'+id&&p.drawn);
 },setup.id,{timeout:30000});
 const start=await page.evaluate(()=>{
  const g=(window as any).__game;
  g.setWantedLevel(2);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,2296,-1696,13);
  return g.gameTimeMs();
 });
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+1700,start);
 const result=await page.evaluate(id=>{
  const g=(window as any).__game,{pickups,stats,wanted}=g.missionForProfiling().runtime.game;
  return {level:wanted.level,bribes:stats.get(182),reported:pickups.hasBeenCollected(id),again:pickups.hasBeenCollected(id)};
 },setup.id);
 console.log('bribe result',result);
 expect(result).toEqual({level:1,bribes:setup.bribes+1,reported:true,again:false});
});
