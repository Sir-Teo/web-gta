import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true});
async function stage(page:Page,offsets:number[][]){
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 // Start farther west on the open street so the long-range line stops before Sweet's house.
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.placePlayer(2470,g.groundAt(2470,1676,20)+.025,1676);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const handles=await page.evaluate(offsets=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  m.runtime.world.givePedWeapon(1,22,34);
  m.runtime.world.setPedCurrentWeapon(1,22);
  m.runtime.game.stats.set(69,0);
  g.turnPlayer(Math.PI/2);g.render().yaw=-Math.PI/2;
  return offsets.map(([forward,side])=>m.peds.create(4,'MALE01',{x:p.x+forward,y:-(p.z+side),z:p.y}));
 },offsets);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.weapons().ready&&h.every((id:number)=>{
   const p=m.peds.entity(id);
   return p?.view.hasHitSpheres&&!p.collisionWait&&!p.collider.isSensor();
  });
 },handles);
 await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  for(const id of h)m.runtime.world.freezePedPosition(id,true);
 },handles);
 return handles as number[];
}

const sample=(page:Page,handles:number[])=>page.evaluate(h=>{
 const g=(window as any).__game,m=g.missionForProfiling(),w=g.weapons(),info=w.inventory.info(),aim=g.render().aimAssist;
 const candidates=w.automaticAimTargets(info);
 const match=h.map(id=>candidates.find((t:any)=>t.handle===m.peds.entity(id).collider.handle));
 return {eligible:match.map(Boolean),aimed:match.findIndex(t=>t&&aim&&Math.hypot(t.position.x-aim.x,t.position.y-aim.y,t.position.z-aim.z)<.12),
  range:info.targetRange,aiming:w.aiming,locked:!!aim,faults:g.state().subsystemFaults};
},handles);

test('touch lock-on ranks a marked pedestrian above the nearer one and releases hidden targets',async({page})=>{
 const h=await stage(page,[[9,.25],[13,3.4]]);
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.setPedIsTargetPriority(id,true),h[1]);
 const aim=page.locator('.touch-button.aim');
 await aim.tap();
 await expect.poll(()=>sample(page,h)).toMatchObject({aiming:true,aimed:1,eligible:[true,true]});
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.setPedVisible(id,false),h[1]);
 await expect.poll(()=>sample(page,h)).toMatchObject({aimed:0,eligible:[true,false]});
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.setPedNeverTargeted(id,true),h[0]);
 await expect.poll(()=>sample(page,h)).toMatchObject({aimed:-1,eligible:[false,false],locked:false,faults:[]});
 await aim.tap();
});

test('the pistol lock ends at the current skill range while the bullet can still reach farther',async({page})=>{
 const h=await stage(page,[[27,0]]);
 const aim=page.locator('.touch-button.aim');
 await aim.tap();
 await expect.poll(()=>sample(page,h)).toMatchObject({aiming:true,range:25,eligible:[false],locked:false});
 const skill=(points:number)=>page.evaluate(value=>(window as any).__game.missionForProfiling().runtime.game.stats.set(69,value),points);
 await skill(300);
 await expect.poll(()=>sample(page,h)).toMatchObject({range:30,eligible:[true],aimed:0});
 await skill(0);
 await expect.poll(()=>sample(page,h)).toMatchObject({range:25,eligible:[false],locked:false,faults:[]});
 await aim.tap();
});

test('a locked pistol shot checks the selected ped for practice and damages the actual object',async({page})=>{
 const h=await stage(page,[[12,0]]);
 const atm=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position,r=g.missionForProfiling().runtime;
  const point={x:p.x,y:p.y+.78,z:p.z-3.4};
  const o=r.game.objects.create('KMB_ATM3',{x:point.x,y:-point.z,z:point.y-.12},{external:false,missionCleanup:false});
  r.game.objects.setCollisionDamageEnabled(o.handle,false);
  return {handle:o.handle,point};
 });
 await page.waitForFunction(({handle,point})=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.rayBetween({...p,y:p.y+1.3},{...point,z:point.z-1})?.scriptObject===handle;
 },atm);
 const aim=page.locator('.touch-button.aim');
 await aim.tap();
 await expect.poll(()=>sample(page,h)).toMatchObject({aimed:0,aiming:true});
 const shoot=async()=>{
  // Supply a deliberately off-axis shot so the lock and the actual victim differ.
  await expect.poll(()=>page.evaluate(({point:q})=>(window as any).__game.fireAt(q.x,q.y,q.z),atm)).toBe(true);
  return page.evaluate(({handle,ped})=>{
   const m=(window as any).__game.missionForProfiling(),game=m.runtime.game,o=game.objects.at(handle);
   return {skill:game.stats.get(69),ped:m.peds.entity(ped).health,hp:o.health,weapon:o.lastWeaponDamage};
  },{handle:atm.handle,ped:h[0]});
 };
 const before=await page.evaluate(p=>(window as any).__game.missionForProfiling().peds.entity(p).health,h[0]);
 const held=await shoot();
 expect(held).toMatchObject({hp:950,weapon:-1,ped:before});
 expect(held.skill).toBeCloseTo(.8);
 await aim.tap();
 await expect.poll(()=>sample(page,h)).toMatchObject({aiming:false,locked:false});
 expect(await shoot()).toEqual({...held,hp:900});
});

test('a roof attachment has its own target at the extended carrier range, independent of seat flags',async({page})=>{
 await stage(page,[]);
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const vehicle=m.vehicles.create(400,{x:p.x+27,y:-p.z,z:-100},0);
  await m.vehicles.whenSettled(vehicle);
  m.runtime.world.freezeVehiclePosition(vehicle,true);
  const id=m.peds.createOnCar(4,'MALE01',vehicle,{x:0,y:0,z:1.85});
  return {vehicle,id};
 });
 await page.waitForFunction(({id})=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(id);
  return g.weapons().attachedPeds().some((s:any)=>s.rider===p&&s.hitBounds());
 },setup);
 await page.evaluate(({id})=>(window as any).__game.missionForProfiling().runtime.world.setPedIsTargetPriority(id,true),setup);
 const read=()=>page.evaluate(({id,vehicle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=g.weapons(),info=w.inventory.info();
  const p=m.peds.entity(id),mount=m.vehicles.entity(vehicle);
  const torso=w.attachedPeds().find((s:any)=>s.rider===p).hitBounds().center;
  const aim=g.render().aimAssist;
  const candidates=w.automaticAimTargets(info).filter((s:any)=>s.vehicleBody===mount.car.body.handle);
  return {total:candidates.length,priority:candidates[0]?.targetPriority,extended:candidates[0]?.rangeMultiplier,
   aimed:!!aim&&Math.hypot(torso.x-aim.x,torso.y-aim.y,torso.z-aim.z)<.15,range:info.targetRange,faults:g.state().subsystemFaults};
 },setup);
 const aim=page.locator('.touch-button.aim');
 await aim.tap();
 await expect.poll(read).toMatchObject({total:1,priority:true,extended:3,range:25,aimed:true,faults:[]});
 await page.evaluate(({id})=>(window as any).__game.missionForProfiling().runtime.world.setPedNeverTargeted(id,true),setup);
 await expect.poll(read).toMatchObject({total:0,aimed:false,faults:[]});
 await aim.tap();
});
