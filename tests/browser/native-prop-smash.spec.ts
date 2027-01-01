import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a Sanchez can break a rail-side mesh fence without a wall-impact ejection',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.placePlayer(2286,28,1486));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),p=s.player.position;
  return s.player.grounded&&!s.terrainHold&&Math.hypot(p.x-2286,p.z-1486)<3&&g.sim.collisionLoaded(2286,1474);
 },undefined,{timeout:60000});
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.vehicles.create(468,{x:2286,y:-1486,z:g.groundAt(2286,1486,24)+.7},0);
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.body.isEnabled(),handle);
 await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),bike=m.vehicles.entity(h);
  m.runtime.world.warpPedIntoCar(1,h);
  bike.body.setRotation({x:0,y:0,z:0,w:1},true);
  bike.body.setLinvel({x:0,y:0,z:-23},true);
 },handle);
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(()=>page.evaluate(h=>{
   const g=(window as any).__game,bike=g.missionForProfiling().vehicles.entity(h);
   const fence=g.smashedProps().find((p:{model:string;position:number[]})=>p.model==='dyn_mesh_2'&&Math.hypot(p.position[0]-2285.9,p.position[1]+1474)<.2);
   return {broke:!!fence,riding:bike.occupied,past:bike.body.translation().z<1472.5};
  },handle),{timeout:12000}).toEqual({broke:true,riding:true,past:true});
 }finally{await page.keyboard.up('KeyW');}
});

test('the world car ploughs through OBJECT.DAT street props instead of stopping dead',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 // From free roam: INTRO holds CJ for its ride, and F does nothing meanwhile.
 await endStoryMission(page);
 // Props only respond once OBJECT.DAT has classified the placements as dummies.
 await expect.poll(async()=>(await state()).objectKinds.includes('dummy'),{timeout:30000}).toBe(true);
 // The Greenwood streams in after CJ lands; F does nothing until it is there.
 await expect.poll(async()=>(await state()).nativeCar!=null,{timeout:30000}).toBe(true);
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>(await state()).nativeCar.occupied,{timeout:15000}).toBe(true);
 await page.waitForTimeout(1500);
 // Drive north out of the Johnson house drive, through the bag, box and lamppost on the kerb.
 const trace:{z:number;speed:number;smashed:number}[]=[];
 await page.keyboard.down('KeyW');
 for(let i=0;i<14;i++){
  await page.waitForTimeout(200);
  const car=(await state()).nativeCar;trace.push({z:car.position.z,speed:Math.hypot(car.velocity.x,car.velocity.z),smashed:car.propsSmashed});
 }
 await page.keyboard.up('KeyW');
 const smashed=await page.evaluate(()=>(window as any).__game.smashedProps());
 const first=trace.findIndex(t=>t.smashed>0);
 expect(first,JSON.stringify(trace)).toBeGreaterThan(0);
 expect(smashed.map((p:{model:string})=>p.model.toLowerCase())).toEqual(expect.arrayContaining(['blackbag2']));
 // The prop's native push back costs speed, but the car carries on past the kerb line.
 const before=trace[first-1].speed,after=trace[first].speed;
 expect(before).toBeGreaterThan(12);
 expect(after).toBeGreaterThan(before*.3);
 expect(Math.min(...trace.map(t=>t.z))).toBeLessThan(1653);
 // lamppost3 is BREAKABLE: BreakObject_c throws its three material groups, which land and fade out.
 expect(smashed.map((p:{model:string})=>p.model.toLowerCase())).toContain('lamppost3');
 const pieces=(await state()).breakObjects;
 expect(pieces.active).toBe(1);expect(pieces.drawn).toBe(1);expect(pieces.groups[0]).toHaveLength(3);
 await expect.poll(async()=>(await state()).breakObjects.groups[0]?.every((g:{stopped:boolean})=>g.stopped)??true,{timeout:10000}).toBe(true);
 await expect.poll(async()=>(await state()).breakObjects.active,{timeout:15000}).toBe(0);
 // Streaming windows replaced meanwhile must not bring the smashed props back.
 expect(await page.evaluate(()=>(window as any).__game.revivedProps())).toBe(0);
 expect(errors).toEqual([]);
});

test('a car uproots a fire hydrant and keeps most of its speed',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 // From free roam: INTRO holds CJ for its ride, and F does nothing meanwhile.
 await endStoryMission(page);
 await expect.poll(async()=>(await state()).objectKinds.includes('dummy'),{timeout:30000}).toBe(true);
 // The Greenwood streams in after CJ lands; F does nothing until it is there.
 await expect.poll(async()=>(await state()).nativeCar!=null,{timeout:30000}).toBe(true);
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>(await state()).nativeCar.occupied,{timeout:15000}).toBe(true);
 await page.waitForTimeout(1500);
 // Line up on the hydrant at native (2495.3, -1653.7): uproot limit 100, mass 150.
 await page.evaluate(()=>(window as any).__game.placeCar(2495.3,13.3,1668));await page.waitForTimeout(500);
 const trace:{speed:number;uprooted:number}[]=[];
 await page.keyboard.down('KeyW');
 for(let i=0;i<60;i++){
  await page.waitForTimeout(50);
  const car=(await state()).nativeCar;trace.push({speed:Math.hypot(car.velocity.x,car.velocity.z),uprooted:car.propsUprooted});
  if(car.propsUprooted&&trace.length>trace.findIndex(t=>t.uprooted)+2)break;
 }
 await page.keyboard.up('KeyW');
 const hit=trace.findIndex(t=>t.uprooted>0);
 expect(hit,JSON.stringify(trace)).toBeGreaterThan(0);
 // The general two-body branch: a 150 kg hydrant takes little of the car's momentum.
 expect(trace[hit].speed).toBeGreaterThan(trace[hit-1].speed*.8);
 // CPhysical::ApplyCollision bursts it: Fx_c::TriggerWaterHydrant's water_hydrant system plays.
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.fx().snapshot().active??[]),{timeout:5000}).toContain('water_hydrant');
 const moved=async()=>(await page.evaluate(()=>(window as any).__game.movedProps()))[0];
 await expect.poll(async()=>(await moved())?.dynamic).toBe(true);
 // The two emitters use local +Z. Rotating that axis into the road still produces an active system.
 const origin=[2495.265625,-1653.671875,12.9140625];
 const spray=()=>page.evaluate(()=>{
  const g=(window as any).__game,fx=g.fx().manager;
  const system=fx.systems.find((s:any)=>s.name==='water_hydrant');
  const rising=system?.emitters.map(({prim}:any)=>prim.particles.some((p:any)=>p.system===system&&p.vel[2]>8));
  const high=system?.emitters.some(({prim}:any)=>prim.particles.some((p:any)=>p.system===system&&p.pos[2]>system.local[11]+2));
  return {matrix:system?Array.from(system.composite()):null,rising,high,audio:g.state().audio.native.hydrants};
 });
 const matrix=[1,0,0,0,1,0,0,0,1,...origin];
 await expect.poll(spray,{timeout:5000}).toEqual({matrix,rising:[true,true],high:true,audio:{systems:1,voices:2}});
 await page.waitForTimeout(3000);
 // Knocked off its spot, and still there after any streaming window replacement.
 const after=await moved();
 expect(after.key).toBe('fire_hydrant:2495.27:-1653.67:12.91');
 // Once it has lain still for ten game frames CObject::ProcessControl makes it static again, where it rests.
 expect(Math.hypot(after.at.x-2495.27,after.at.z-1653.67)).toBeGreaterThan(2);
 expect((await spray()).matrix).toEqual(matrix);
 // Emission ends at ten seconds. Let the remaining splash particles drain as well.
 await expect.poll(spray,{timeout:20000}).toMatchObject({matrix:null,audio:{systems:0,voices:0}});
 expect(errors).toEqual([]);
});

test('a grenade uses the hydrant mass immediately and its resting position on a later blast',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.state().objectKinds.includes('dummy')&&g.sim.collisionLoaded(2495,1654);
 });
 const blast=()=>page.evaluate(()=>{
  const g=(window as any).__game;
  const prop=g.propsNamed('fire_hydrant').find((p:any)=>p.position[0]===2495.265625&&p.position[1]===-1653.671875);
  const body=g.sim.world.getCollider(prop.handle).parent(),at=body.translation();
  // Put the second blast between the original location and the settled object. Using the
  // original centre would either miss the prop or push it in the opposite direction.
  const dx=at.x-prop.position[0],dz=at.z+prop.position[1],distance=Math.hypot(dx,dz);
  const x=distance?dx/distance:-1,z=distance?dz/distance:0;
  g.explodeAt(at.x-.75*x,at.y,at.z-.75*z,0);
  const v=body.linvel();
  return {distance,dynamic:body.isDynamic(),mass:body.mass(),along:v.x*x+v.z*z,up:v.y};
 });
 const first=await blast();
 expect(first.distance).toBe(0);
 // Full-strength grenade at rest. Read before the next physics tick can update mass or damp speed.
 const check=(hit:typeof first)=>{
  expect(hit.dynamic).toBe(true);
  expect(hit.mass).toBeCloseTo(150,3);
  expect(hit.along).toBeCloseTo(300*50/1400,3);
  expect(hit.up).toBeCloseTo(.2*300*50/1400,3);
 };
 check(first);
 await page.waitForFunction(()=>(window as any).__game.movedProps().some((p:any)=>
  p.key==='fire_hydrant:2495.27:-1653.67:12.91'&&p.at&&!p.dynamic),undefined,{timeout:20000});
 const second=await blast();
 expect(second.distance).toBeGreaterThan(.75);
 check(second);
});

test('the combine can break both adjoining mesh panels at the barn in one approach',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 // The seam between the two DYN_MESH_2 placements is near X -987.
 // The header is wider than one panel. The second contact must survive
 // removal of the first, including when both happen on one physics step.
 await page.evaluate(()=>(window as any).__game.placePlayer(-987,77,1578));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.player.grounded&&!s.terrainHold&&s.objectKinds.includes('dummy')&&
   Math.abs(s.player.position.x+987)<3&&g.sim.collisionLoaded(-987,1601);
 });
 const id=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(532,{x:-987,y:-1578,z:77.4},180);
  await m.vehicles.whenSettled(h);
  w.warpPedIntoCar(1,h);
  w.setVehicleHeading(h,180);
  w.setVehicleForwardSpeed(h,15);
  return h;
 });
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(()=>page.evaluate(h=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const panels=g.smashedProps().filter((p:any)=>p.model==='dyn_mesh_2'&&Math.abs(p.position[1]+1601.5)<.3);
   return {broken:[-984.43,-989.48].map(x=>panels.some((p:any)=>Math.abs(p.position[0]-x)<.1)),
    driver:w.pedVehicle(1)===h,past:w.vehiclePosition(h).y < -1607,faults:g.state().subsystemFaults};
  },id),{timeout:9500}).toEqual({broken:[true,true],driver:true,past:true,faults:[]});
 }finally{await page.keyboard.up('KeyW');}
});
