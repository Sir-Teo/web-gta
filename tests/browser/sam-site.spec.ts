import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CObject::ProcessSamSiteBehaviour (reversed): Area 69's SAM sites, real objects within 750 of the player
 * (FindDummyDistForModel), turn on a player flying near and fire heat-seeking rockets at his plane. They stood still
 * as part of the map, and SET_AREA51_SAM_SITE and SET_AIRCRAFT_CARRIER_SAM_SITE (MANSIO2) switched nothing. */
test('an Area 69 SAM site turns on the player\'s plane and fires a heat-seeker at it',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,250,1830,18));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;},undefined,{timeout:90000});
 // The sites near him have become objects.
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().samSites.size as number),{timeout:30000}).toBeGreaterThan(0);
 const site=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),o=m.runtime.game.objects,scene=g.terrainForProfiling();
  const distance=({position:p}:any)=>Math.hypot(p.x-250,p.y-1830);
  const [{key,s}]=[...m.samSites].map(([key,{handle}]:[string,{handle:number}])=>({key,s:o.at(handle)}))
   .sort((a,b)=>distance(a.s)-distance(b.s));
  // Reintroduce the original map copy as a new terrain window would. The refresh
  // should suppress it without replacing the live launcher about to target CJ.
  const visible=()=>!scene.populationPlacement(key).hidden;
  const initial=visible();
  scene.setModelPlacementTaken(key,false);
  const reappeared=visible();
  m.runtime.world.manageAllPopulation();
  const refresh={initial,reappeared,visible:visible(),retained:m.samSites.get(key).handle===s.handle,area:s.areaCode};
  return {handle:s.handle as number,position:s.position as {x:number;y:number;z:number},heading:s.heading as number,refresh};
 });
 expect(site.refresh).toEqual({initial:false,reappeared:true,visible:false,retained:true,area:0});
 // A plane held 80 off and 40 up, the player at its controls.
 const w=(fn:string,...args:unknown[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 const plane=await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().vehicles.create(476,{x,y,z},0) as number,{x:site.position.x+80,y:site.position.y,z:site.position.z+40});
 await page.waitForFunction((h:number)=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),plane,{timeout:60000});
 await w('freezeVehiclePosition',plane,true);
 await w('warpPedIntoCar',1,plane);
 const heatSeekers=()=>page.evaluate((h:number)=>{const g=(window as any).__game,body=g.missionForProfiling().vehicles.entity(h).body.handle;
  return g.weapons().projectiles.filter((p:any)=>p.weapon===36&&p.target===body&&p.byPlayer===false).length as number;},plane);
 await expect.poll(heatSeekers,{timeout:20000}).toBeGreaterThan(0);
 const turned=await page.evaluate((h:number)=>(window as any).__game.missionForProfiling().runtime.game.objects.at(h).heading as number,site.handle);
 expect(turned).not.toBeCloseTo(site.heading,3);
 expect(errors).toEqual([]);
});

test('a SAM site locks onto CJ on the jetpack and plots its heat-seeker in red',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:70000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,sim=g.sim,world=g.missionForProfiling().world,weapons=g.weapons();
  const onFoot=world.samSiteTarget();
  sim.startJetPack();
  const p=sim.player.position,target=world.samSiteTarget();
  // Sample the launch before the first homing update. A north-facing site fires forward plus up.
  world.fireSamRocket({x:p.x,y:-p.z-60,z:p.y+5},{x:0,y:1,z:1});
  const shot=weapons.projectiles.find((q:any)=>q.weapon===36&&!q.byPlayer);
  return {onFoot,target,p:{...p},kind:shot?.kind,locked:shot?.target===sim.playerBody.handle,
   origin:shot?.position,forward:shot?.forward,velocity:shot?.velocity,blips:weapons.missileBlips(p.y+1)};
 });
 const {x,y,z}=result.p;
 expect(result.onFoot).toBeUndefined();
 expect(result.target).toEqual({x,y:-z,z:y+1});
 expect(result.kind).toBe('guided');
 expect(result.locked).toBe(true);
 expect(result.origin).toEqual({x,y:y+5,z:z+60});
 expect(result.forward).toEqual({x:0,y:1,z:-1});
 expect(result.velocity).toEqual({x:0,y:10,z:-10});
 expect(result.blips).toContainEqual({x,z:z+60,dz:expect.closeTo(4,8),size:1,colour:'#f00'});
});
