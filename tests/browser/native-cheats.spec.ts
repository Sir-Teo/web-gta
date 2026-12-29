import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
// CCheat: typed PC codes. HESOYAM pays and heals, AEZAKMI keeps the stars away, AIWPRTON sets a Rhino down across
// CJ's path, ZEIIVG toggles green lights on and off, and KANGAROO multiplies the jump force by ten.
test('typed cheat codes apply their effects',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await page.evaluate(()=>{const g=(window as any).__game;g.placePlayer(2470,g.groundAt(2470,1660,30),1660);g.turnPlayer(Math.PI/2);});
 await page.waitForTimeout(500);
 const money=(await state()).money;
 await page.keyboard.type('HESOYAM',{delay:30});
 await expect.poll(async()=>(await state()).cheats.times).toBe(1);
 // CHEAT1 in the help box, and STAT_TIMES_CHEATED is the count.
 await expect(page.locator('.help-box')).toHaveText('Cheat activated');
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.runtime.game.stats.get(137)),{timeout:30000}).toBe(1);
 const paid=await state();expect(paid.player.armour).toBe(100);expect(paid.player.health).toBe(125);
 expect(paid.money-money).toBe(250000);
 await page.keyboard.type('AEZAKMI',{delay:30});await page.keyboard.type('OSRBLHH',{delay:30});
 await expect.poll(async()=>(await state()).cheats.times).toBe(3);
 expect((await state()).cheats.active).toContain('neverWanted');expect((await state()).wanted.level).toBe(0);
 await page.evaluate(()=>{const g=(window as any).__game;g.placePlayer(2495,g.groundAt(2495,1668,30),1668);});
 await page.keyboard.type('AIWPRTON',{delay:30});
 await expect.poll(async()=>(await state()).fleet?.cars.some((c:any)=>c.modelId===432),{timeout:20000}).toBe(true);
 const s=await state(),rhino=s.fleet.cars.find((c:any)=>c.modelId===432),p=s.player.position;
 // In front of CJ, its bounding radius and 2 units out. Typing taps the movement keys (the codes carry A, S, W and D), so
 // his heading when the last letter fires is whatever the taps left: the tank is measured along that heading.
 const fx=Math.sin(s.player.heading),fz=Math.cos(s.player.heading),along=(rhino.position.x-p.x)*fx+(rhino.position.z-p.z)*fz,across=Math.abs((rhino.position.x-p.x)*fz-(rhino.position.z-p.z)*fx);
 expect(along).toBeGreaterThan(4);expect(across).toBeLessThan(along);
 await page.keyboard.type('ZEIIVG',{delay:30});await expect.poll(async()=>(await state()).cheats.active).toContain('greenLights');
 await page.keyboard.type('ZEIIVG',{delay:30});await expect.poll(async()=>(await state()).cheats.active).not.toContain('greenLights');
 // Mega jump: ten times the 8.5 launch force.
 await page.evaluate(()=>{const g=(window as any).__game;g.placePlayer(2482,g.groundAt(2482,1676,40),1676);});await page.waitForTimeout(500);
 await page.keyboard.type('KANGAROO',{delay:30});await expect.poll(async()=>(await state()).cheats.active).toContain('megaJump');
 const ground=(await state()).player.position.y;
 await page.keyboard.down('Space');await page.waitForTimeout(100);await page.keyboard.up('Space');
 let peak=ground;for(let i=0;i<20;i++){await page.waitForTimeout(100);peak=Math.max(peak,(await state()).player.position.y);}
 expect(peak-ground).toBeGreaterThan(20);
 await page.screenshot({path:'artifacts/native-cheats.png'});
 expect(errors).toEqual([]);
});

test('a Vortex spawned by the Grove Street fence survives the initial contact',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});await endStoryMission(page);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().player.grounded)).toBe(true);
 await page.evaluate(()=>{
  const game=(window as any).__game;
  // Face the fence on the east side of the Grove Street spawn.
  game.turnPlayer(1.43117);
  game.spawnVehicle(539);
 });
 const state=()=>page.evaluate(()=>{
  const game=(window as any).__game;
  return game.state().fleet?.cars.find((car:any)=>car.modelId===539);
 });
 await expect.poll(async()=>(await state())?.position,{timeout:30000}).toBeDefined();
 const started=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>=start+1500,started);
 expect(await state()).toMatchObject({wrecked:false});
 expect((await state()).health).toBeGreaterThan(900);
 expect(errors).toEqual([]);
});

// JCNRUAD (smash n boom): CAutomobile::VehicleDamage blows up a car the player's vehicle rams.
test('smash n boom blows up the car the player rams',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>(await state()).nativeCar.occupied,{timeout:15000}).toBe(true);
 await page.waitForTimeout(1000);
 await page.keyboard.type('JCNRUAD',{delay:30});await expect.poll(async()=>(await state()).cheats.active).toContain('smashNBoom');
 await page.keyboard.type('UBHYZHQ',{delay:30});
 await expect.poll(async()=>(await state()).fleet?.cars.some((c:any)=>c.modelId===408),{timeout:20000}).toBe(true);
 await page.waitForTimeout(1000);
 const trash=(await state()).fleet.cars.find((c:any)=>c.modelId===408);expect(trash.wrecked).toBe(false);
 // Twelve metres south of it, facing north (heading 0 drives along -z), and away.
 await page.evaluate(({x,y,z})=>(window as any).__game.placeCar(x,y+.5,z+12,0),trash.position);
 for(let i=0;i<30&&!(await state()).fleet.cars.find((c:any)=>c.modelId===408)?.wrecked;i++){await page.evaluate(()=>(window as any).__game.launchCar(15));await page.waitForTimeout(50);}
 await expect.poll(async()=>(await state()).fleet?.cars.find((c:any)=>c.modelId===408)?.wrecked,{timeout:5000}).toBe(true);
 expect(errors).toEqual([]);
});

test('the typed invisible car toggle keeps fitted wheels and restores the body and spoiler',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await page.evaluate(async()=>{
  const g=(window as any).__game,fleet=g.fleet(),up=fleet.catalog.upgrades;
  const car=await fleet.spawnScriptCar(560,{x:2481,y:g.groundAt(2481,1666,40),z:1666},Math.PI/2);
  (window as any).__sultan=car;
  fleet.drawUpgradePart(car,up.idOf('wheel_sr6'));
  fleet.drawUpgradePart(car,up.idOf('spl_a_s_b'));
 });
 const visible=()=>page.evaluate(()=>{
  const car=(window as any).__sultan.car,root=car.root,wheels=new Set(Object.values(car.wheelFrameNames()));
  let body=0,spoiler=0,rims=0;
  root.traverseVisible((mesh:any)=>{
   if(mesh.userData.nativeAtomic===undefined)return;
   let part=false;
   for(let frame=mesh;frame;frame=frame.parent){
    if(frame.userData.nativePart)part=true;
    if(wheels.has(frame.name)){if(part)rims++;return;}
    if(frame.name==='ug_spoiler'&&part){spoiler++;return;}
   }
   body++;
  });
  return {body,spoiler,rims};
 });
 await expect.poll(async()=>{const v=await visible();return v.body>0&&v.spoiler>0&&v.rims>=4;},{timeout:15000}).toBe(true);
 const before=await visible();
 await page.keyboard.type('XICWMD',{delay:30});
 await expect.poll(visible).toEqual({body:0,spoiler:0,rims:before.rims});
 await page.keyboard.type('XICWMD',{delay:30});
 await expect.poll(visible).toEqual(before);
});

test('typed flying cars adds lift to the moving car and switches off again',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const id=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),id=m.vehicles.create(492,{x:2512,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  m.runtime.world.warpPedIntoCar(1,id);
  return id;
 });
 await page.waitForFunction(id=>(window as any).__game.missionForProfiling().vehicles.entity(id)?.occupied,id);
 const probe=()=>page.evaluate(async id=>{
  const g=(window as any).__game,car=g.missionForProfiling().vehicles.entity(id),body=car.body;
  // Start both samples clear of the road, with identical forward speed and pitch.
  body.setTranslation({x:2512,y:60,z:1680},true);
  body.setRotation({x:0,y:0,z:0,w:1},true);
  body.setLinvel({x:0,y:0,z:-40},true);
  body.setAngvel({x:0,y:0,z:0},true);
  for(let i=0;i<30&&body.linvel().y===0;i++)await new Promise(requestAnimationFrame);
  return body.linvel().y;
 },id);
 const toggle=async(active:boolean)=>{
  await page.keyboard.type('CHITTYCHITTYBANGBANG',{delay:25});
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().cheats.active.includes('carsFly'))).toBe(active);
 };
 await toggle(true);
 expect(await probe()).toBeGreaterThan(0);
 await toggle(false);
 expect(await probe()).toBeLessThan(0);
});
