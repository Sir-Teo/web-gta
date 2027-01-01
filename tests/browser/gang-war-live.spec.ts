import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('defence cars skip the gathering point, flank the attackers and cancel pending loads at release',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.gangWars()&&g.traffic()&&g.pedestrians()&&g.fleet()&&g.sim.player.grounded;
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,war=g.gangWars(),fleet=g.fleet(),traffic=g.traffic(),crowd=g.pedestrians();
  const {x,y,z}=g.sim.player.position,point={x:x+56,y:-z,z:y};
  const roads=[[56,0],[64,0],[56,-10],[44,0],[70,0]].map(([dx,dz])=>({x:x+dx,y,z:z+dz}));
  const cars:number[][]=[],loads:(()=>boolean)[]=[];
  let precision=0;
  // Make asset loading deterministic while exercising the live mission host.
  traffic.roadNodesNear=(_:unknown,r:number,n:number)=>roads.slice(0,n);
  crowd.spawnAttackWave=async(_:number,n:number,at:unknown,accuracy:number)=>{precision=accuracy;return n;};
  fleet.gangCarModel=()=>492;
  fleet.spawnTrafficCar=async(_:number,p:{x:number;z:number},angle:number,permit=()=>true)=>{
   cars.push([p.x-x,p.z-z,Math.round(-Math.sin(angle))||0,Math.round(-Math.cos(angle))||0]);
   loads.push(permit);
  };
  const create=()=>war.host.createDefendingGroup(0,point,.21);
  const loading=create();
  await Promise.resolve();
  const ready=create(),before=loads.map(ok=>ok());
  war.endGangWar(true);
  return {loading,ready,precision,cars,before,after:loads.map(ok=>ok())};
 });
 expect(result).toEqual({loading:false,ready:true,precision:77,
  cars:[[64,0,0,1],[56,-10,1,0],[44,0,0,-1]],before:[true,true,true],after:[false,false,false]});
});

test('provoking a war in Ballas turf starts the waves: attackers arrive, and clearing them shifts the zone to the Families',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 await expect.poll(async()=>(await state()).pedestrians?.ready,{timeout:30000}).toBe(true);
 await expect.poll(async()=>(await state()).gangWars!=null,{timeout:30000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setGangWarsActive(true));
 // East Los Santos (ELS4), Ballas turf north of Grove Street (native x 2527, y -1541): held at 120 up while the
 // terrain window streams in under him, then set on the ground, since the whole drop would kill him and the war's
 // zone would be the one around County General's door.
 await page.evaluate(()=>(window as any).__game.placePlayer(2527,120,1541));
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.groundAt(2527,1541,100)),{timeout:90000}).not.toBeNull();
 await page.evaluate(()=>{const g=(window as any).__game;g.placePlayer(2527,g.groundAt(2527,1541,100)+.05,1541);});
 await page.waitForTimeout(1000);
 await expect.poll(async()=>(await state()).player.grounded,{timeout:90000}).toBe(true);
 await expect.poll(async()=>(await state()).gangWars?.here?.gangStrength?.[0]??0,{timeout:30000}).toBeGreaterThanOrEqual(20);
 await page.waitForTimeout(1500);
 const strengths=async()=>{const h=(await state()).gangWars.here;return {ballas:h.gangStrength[0],grove:h.gangStrength[1]};};
 const before=await strengths();
 // Three kills' worth of provocation: the war starts in the zone the player stands in.
 await page.evaluate(()=>{(window as any).__game.gangWars().provocation=3;});
 await expect.poll(async()=>(await state()).gangWars.state,{timeout:5000}).toBe(1);
 const history=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.messages.previousBriefs
  .flatMap((entry:any)=>entry?.key.startsWith('GW_')?[entry.key]:[]));
 const started=(await state()).gangWars;
 expect(await history()).toEqual(['GW_PROV']);
 expect(started.gang1).toBe(0);expect(started.zone).toBeTruthy();
 // The first wave stands within the 10 s wait plus loading; its attackers are armed gang peds on the kill task.
 await expect.poll(async()=>(await state()).gangWars.state,{timeout:60000}).toBe(2);
 await expect.poll(async()=>((await state()).pedestrians.people as any[]).filter(p=>p.attackWave).length,{timeout:20000}).toBeGreaterThanOrEqual(4);
 const wave=((await state()).pedestrians.people as any[]).filter(p=>p.attackWave);
 expect(wave.every(p=>p.gang===0)).toBe(true);
 // The DEALER script must not take a live attacker as a buyer and retain the corpse after the wave.
 const claimed=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const candidates=m.world.randomStreetPeds().filter((q:any)=>q.ped.attackWave);
  const buyers=g.pedestrians().people.filter((p:any)=>p.attackWave&&p.health>0).map((p:any)=>{
   const v=p.actor.player.position;
   return m.runtime.world.randomDrugsBuyerInSphere(v.x,-v.z,v.y+1,.01);
  });
  return {candidates:candidates.length,buyers};
 });
 expect(claimed.candidates).toBe(0);
 expect(claimed.buyers.length).toBeGreaterThan(0);
 expect(claimed.buyers.every((handle:number)=>handle===-1)).toBe(true);
 // CreateAttackWave's drive-by car: Ballas, crewed, on its way in (it waits for the collision 160 units out first).
 await expect.poll(async()=>((await state()).driveby?.units??[]).filter((u:any)=>u.wave&&u.gang===0).length,{timeout:20000}).toBe(1);
 // Clearing the wave moves 30 % of the Ballas strength to the Families and readies the second wave.
 for(const p of wave)await page.evaluate(id=>(window as any).__game.killPed(id),p.id);
 await expect.poll(async()=>(await state()).gangWars.state,{timeout:20000}).toBe(3);
 expect(await history()).toEqual(['GW_CLR1','GW_PROV']);
 const after=await strengths();
 expect(after.ballas).toBe(Math.trunc(before.ballas*.7));expect(after.grove).toBe(before.grove+before.ballas-after.ballas);
 expect((await state()).player.health).toBeGreaterThan(0);
 expect(errors).toEqual([]);
});
