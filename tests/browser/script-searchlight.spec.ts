import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

/** CREATE_SEARCHLIGHT and IS_CHAR_IN_SEARCHLIGHT (MAF4's Area 69, WUZI2): CTheScripts' script searchlights, whose
 * beam CHeli::SearchLightCone draws and whose lit ellipse on the ground the scripts test (ScmSearchlights.ts). None of
 * the searchlight commands had a world hook: the beams were never drawn and the stealth tests never answered. */
test('a script searchlight lights CJ where its beam meets the ground, and lets him go when it is pointed away',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const light=await page.evaluate(()=>{const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  return w.createSearchlight({x:p.x+6,y:p.y,z:p.z+15},{x:p.x,y:p.y,z:p.z-1},20,.3);});
 const lit=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedIsInSearchlight(h,1),light);
 await expect.poll(lit,{timeout:5000}).toBe(true);
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.charInAnySearchlight(1))).toBe(light);
 await page.screenshot({path:test.info().outputPath('searchlight.png')});
 // Swung 15 units off along the ground at 2 a frame: he is in the dark.
 await page.evaluate(h=>{const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);w.moveSearchlightBetweenCoords(h,{x:p.x+15,y:p.y+15,z:p.z},{x:p.x+16,y:p.y+16,z:p.z},2);},light);
 await expect.poll(lit,{timeout:5000}).toBe(false);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deleteSearchlight(h),light);
 expect(await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.searchlightExists(h),light)).toBe(false);
 expect(errors).toEqual([]);
});

test('both clip settings skip props and dummies, then mission termination removes the beam',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await endStoryMission(page);
 const fixture=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const {world}=g.sim,sources=g.terrainForProfiling().sources,template=sources.values().next().value;
  // Keep this stacked collision fixture above the live neighbourhood.
  const x=Math.round(p.x),y=Math.round(p.y),z=Math.round(p.z)+80;
  const floors=['building','dummy','object'].map((entityKind,i)=>({
   collider:world.createCollider(g.RAPIER.ColliderDesc.cuboid(3,.5,3).setTranslation(x,z+4*i-.5,-y)),
   source:{...template,entityKind},
  }));
  // The streamer can replace the neighbourhood while the fixture is up.
  // Keep its classifications on the current collision table until teardown.
  function register(){
   const current=g.terrainForProfiling()?.sources;
   if(!floors.length)return;
   for(const f of floors)current?.set(f.collider.handle,f.source);
   requestAnimationFrame(register);
  }
  register();
  g.towerFixture=floors;
  const f=(value:number)=>{
   const a=new Uint8Array(4);new DataView(a.buffer).setFloat32(0,value,true);return [6,...a];
  };
  const h=[3,0,0];
  const space=Uint8Array.of(0xb1,6,...[x,y,z+16,x,y,z-1,15,.25].flatMap(f),...h,
   0x41,9,...h,4,0,1,0,5,0x30,0x75,0x4e,0);
  r.start(0,[],{space,mission:true}).thread.name='TOWER';
  return {z};
 });
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,l=r.game.searchlights;
  const light=l.lights[l.slotOf(r.missionLocals.getInt32(0,true))];
  return {clip:light?.clipIfColliding,z:light&&Math.round(light.spot.z),vertices:g.state().searchlightBeams};
 });
 await expect.poll(sample).toEqual({clip:false,z:fixture.z,vertices:240});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.world.setSearchlightClipIfColliding(r.missionLocals.getInt32(0,true),true);
  // Force a fresh observation after changing the bit.
  const l=r.game.searchlights;l.lights[l.slotOf(r.missionLocals.getInt32(0,true))].spot.z=0;
 });
 await expect.poll(sample).toEqual({clip:true,z:fixture.z,vertices:240});
 // Reclassify just the highest collider. A building at that height must stop the beam.
 await page.evaluate(()=>{(window as any).__game.towerFixture[2].source.entityKind='building';});
 await expect.poll(sample).toEqual({clip:true,z:fixture.z+8,vertices:240});
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.terminateAllWithName('TOWER');
  for(const {collider} of g.towerFixture.splice(0)){
   g.terrainForProfiling().sources.delete(collider.handle);g.sim.world.removeCollider(collider,false);
  }
  delete g.towerFixture;
 });
 await expect.poll(sample).toMatchObject({vertices:0});
 expect(errors).toEqual([]);
});
