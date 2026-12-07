import {test,expect} from '@playwright/test';

/** A traffic car with its driver, and a world stepped around it. */
const setup=`
  const [{WorldTraffic},{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all(['/src/simulation/WorldTraffic.ts','/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const sim=new Simulation(),scene=new THREE.Scene(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(700,.5,700).setTranslation(2490,12,1680));sim.respawn={x:2495,y:12.55,z:1687};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  const fleet=new WorldFleet(sim,scene,await loadWorldRoadMaterials(base),undefined,base),traffic=new WorldTraffic(sim,fleet,base);
  for(let i=0;i<300&&!traffic.snapshot().cars.length;i++){traffic.update(i*2100);await new Promise(r=>setTimeout(r,20));}
  if(!fleet.cars.size)throw new Error(JSON.stringify(traffic.snapshot()));
  const car=[...fleet.cars][0];
  const tick=()=>{const at=car.car.body.translation();sim.player.position={x:at.x+10,y:at.y,z:at.z+10};traffic.beforeStep(1/60);for(const c of fleet.cars)c.beforeStep(1/60,{x:0,y:0},false);sim.world.step();for(const c of fleet.cars)c.afterStep?.(1/60);traffic.afterStep?.(1/60);};
  for(let i=0;i<60;i++)tick();
`;

test('road placement returns the closest land vehicle nodes beside city streets and docks',async({page})=>{
 test.setTimeout(90000);await page.goto('/models.html');
 const result=await page.evaluate(async setup=>{
  const run=new Function(`return (async()=>{${setup}
   const nearest=(point,radius,limit)=>{
    const candidates=[...traffic.paths.areas.values()].flatMap(a=>a.nodes).filter(n=>n.kind==='vehicle'&&!n.water);
    const expected=candidates.map(({position:[x,y,height]})=>({x,y:height,z:-y,d:Math.hypot(x-point.x,-y-point.z)}))
     .filter(n=>n.d<=radius).sort((a,b)=>a.d-b.d).slice(0,limit);
    const actual=traffic.roadNodesNear(point,radius,limit);
    const coords=nodes=>nodes.map(({x,y,z})=>[x,y,z]);
    return {expected:coords(expected),actual:coords(actual)};
   };
   try{
    await traffic.paths.loadAround(1450,1740);
    const city=nearest({x:1450,z:1740},30,3);
    const wider=nearest({x:1450,z:1740},400,1);
    await traffic.paths.loadAround(2550,2750);
    const boat=[...traffic.paths.areas.values()].flatMap(a=>a.nodes).find(n=>n.kind==='vehicle'&&n.water);
    if(!boat)throw new Error('Expected a loaded boat path');
    const [x,y]=boat.position;
    return {city,wider,water:nearest({x,z:-y},0,1)};
   }finally{traffic.dispose();fleet.dispose();sim.dispose();}
  })()`);
  return run();
 },setup);
 expect(result.city.expected).toHaveLength(2);
 expect(result.city.actual).toEqual(result.city.expected);
 expect(result.wider.expected).toHaveLength(1);
 expect(result.wider.actual).toEqual(result.wider.expected);
 expect(result.water).toEqual({expected:[],actual:[]});
});

test('a driver shot dead is a corpse from the shot on, even if CJ drags him out at once',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async setup=>{
  const run=new Function(`return (async()=>{${setup}
   try{const before=car.driverDead;const shot=traffic.driverShot(car,500);return {before:!!before,shot,dead:!!car.driverDead};}
   finally{traffic.dispose();fleet.dispose();sim.dispose();}})()`);
  return run();
 },setup);
 expect(result).toEqual({before:false,shot:'killed',dead:true});
});

test('a rammed driver who draws the kill task drives at CJ, and flees the scene instead while CJ is on a mission',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async setup=>{
  const run=new Function(`return (async()=>{${setup}
   try{
    const t=traffic,driver=t.drivers.find(d=>d.car===car);
    t.driverDecisionMaker=()=>2;t.random=()=>.9;t.playerOnMission=()=>true;
    t.collisionEvent(driver,20,true);const onMission={chase:!!driver.chase,flee:!!driver.fleeScene};driver.fleeScene=false;
    t.playerOnMission=()=>false;t.collisionEvent(driver,20,true);
    const at=car.car.body.translation(),goal={x:at.x+25,y:at.y,z:at.z};
    const step=()=>{sim.player.position={...goal};t.beforeStep(1/60);for(const c of fleet.cars)c.beforeStep(1/60,{x:0,y:0},false);sim.world.step();for(const c of fleet.cars)c.afterStep?.(1/60);};
    const d0=Math.hypot(at.x-goal.x,at.z-goal.z);for(let i=0;i<180;i++)step();
    const q=car.car.body.translation();
    return {onMission,chase:!!driver.chase,closed:d0-Math.hypot(q.x-goal.x,q.z-goal.z)};
   }finally{traffic.dispose();fleet.dispose();sim.dispose();}})()`);
  return run();
 },setup);
 expect(result.onMission).toEqual({chase:false,flee:true});
 expect(result.chase).toBe(true);
 expect(result.closed).toBeGreaterThan(5);
});

test('a driver within 45 units of CJ\'s gunshot answers it; a silenced or distant shot goes unheard',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async setup=>{
  const run=new Function(`return (async()=>{${setup}
   try{
    const t=traffic,driver=t.drivers.find(d=>d.car===car);t.driverDecisionMaker=()=>3;
    const at=car.car.body.translation();
    t.gunShot({x:at.x+60,y:at.y,z:at.z},false,true);const far=!!driver.fleeScene;
    t.gunShot({x:at.x+10,y:at.y,z:at.z},true,true);const silenced=!!driver.fleeScene;
    t.gunShot({x:at.x+10,y:at.y,z:at.z},false,true);
    return {far,silenced,near:!!driver.fleeScene,cruise:driver.cruiseSpeed};
   }finally{traffic.dispose();fleet.dispose();sim.dispose();}})()`);
  return run();
 },setup);
 expect(result).toEqual({far:false,silenced:false,near:true,cruise:40});
});

test('a driver CJ wounds answers the damage from his decision maker instead of cruising on',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async setup=>{
  const run=new Function(`return (async()=>{${setup}
   try{
    const t=traffic,driver=t.drivers.find(d=>d.car===car);t.driverDecisionMaker=()=>3;t.random=()=>.3;
    const shot=t.driverShot(car,10);
    return {shot,flee:!!driver.fleeScene,chase:!!driver.chase,health:driver.health};
   }finally{traffic.dispose();fleet.dispose();sim.dispose();}})()`);
  return run();
 },setup);
 expect(result).toEqual({shot:'hit',flee:true,chase:false,health:90});
});

test('a ram from the bike CJ rides provokes the driver as a car\'s does',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async setup=>{
  const run=new Function(`return (async()=>{${setup}
   try{
    const t=traffic,driver=t.drivers.find(d=>d.car===car);t.driverDecisionMaker=()=>3;t.random=()=>.9;t.playerOnMission=()=>false;
    // Meet the car head-on so the 200 kg stand-in for CJ's bike clears the driver's damage threshold.
    const at=car.worldPoint({x:0,y:6,z:0}),heading=car.heading();
    const bike=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x,at.y,at.z)
     .setLinvel(-32*Math.sin(heading),0,-32*Math.cos(heading)).setGravityScale(0));
    sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.4,.6,1).setMass(200),bike);
    car.playerBikeBody=()=>bike.handle;
    let damage=0;const react=car.onCollisionDamage;
    car.onCollisionDamage=(raw,byPlayer)=>{if(byPlayer)damage=Math.max(damage,raw);react(raw,byPlayer);};
    for(let i=0;i<60&&!driver.chase&&!driver.raged&&!driver.fleeScene;i++){t.beforeStep(1/60);for(const c of fleet.cars)c.beforeStep(1/60,{x:0,y:0},false);sim.world.step();for(const c of fleet.cars)c.afterStep?.(1/60);}
    return {chase:!!driver.chase,damage};
   }finally{traffic.dispose();fleet.dispose();sim.dispose();}})()`);
  return run();
 },setup);
 expect(result.damage).toBeGreaterThan(5);
 expect(result.chase).toBe(true);
});
