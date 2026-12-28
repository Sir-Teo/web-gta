import {expect,test} from '@playwright/test';

test('a stationary Andromada strikes CJ and an NPC once with its moving rear ramp',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/models.html');
 const results=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{WorldPlane},{WorldPedestrians},{Simulation},{carsStrikePlayer},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/simulation/WorldPlane.ts',
   '/src/simulation/WorldPedestrians.ts','/src/simulation/Simulation.ts','/src/simulation/playerCarHit.ts',
   '/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(path)));
  await RAPIER.init();
  const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const assets=await catalog.load(592);
  const trial=async(step:number,player:boolean)=>{
   const sim=new Simulation(),scene=new THREE.Scene(),dt=1/60;
   sim.respawn={x:40,y:25,z:50};sim.resetPlayer();
   const crowd=new WorldPedestrians(sim,scene,base,()=>undefined);
   const plane=new WorldPlane(sim,scene,assets,{x:40,y:25,z:11});
   const controls={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
   try{
    plane.startsInAir();plane.missionCar=true;plane.frozen=true;
    crowd.planes=()=>[plane];
    plane.controlMovingComponent(1);
    plane.beforeStep(dt,controls);sim.world.step();plane.afterStep();
    const body=plane.body,start=body.translation(),probe=new RAPIER.Capsule(.6,.42);
    const [handle,source]=[...plane.physical.sources].find(([,s])=>s.kind==='mesh'&&s.component!=='fixed')!;
    const ramp=sim.world.getCollider(handle),mesh=source.mesh;
    // Use the rear material-65 triangle of the rotated aircraft mesh.
    const centres:number[][]=[];
    for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
     const [a,b,c]=mesh.indices.slice(3*t,3*t+3);
     centres.push([0,1,2].map(k=>(mesh.positions[a*3+k]+mesh.positions[b*3+k]+mesh.positions[c*3+k])/3));
    }
    const [x,y,z]=centres.sort((a,b)=>a[1]-b[1])[0];
    const centre=new THREE.Vector3(x,z,-y).applyQuaternion(body.rotation()).add(start);
    const ray=new RAPIER.Ray({x:centre.x,y:centre.y+1,z:centre.z},{x:0,y:-1,z:0});
    const surface=()=>ramp.castRayAndGetNormal(ray,2,false);
    const hit=surface(),face=hit.featureId%mesh.materials.length;
    // Bottom hemisphere at .3 m above the feet, leaving an 8 mm gap.
    const foot=new THREE.Vector3().copy(ray.pointAt(hit.timeOfImpact)).addScaledVector(hit.normal,.428);
    foot.y-=.3;
    const ped=player?undefined:await crowd.spawnScripted('MALE01',foot,0);
    if(player){
     sim.placePlayerFeet(foot.x,foot.y,foot.z);
     sim.player.grounded=true;sim.player.verticalSpeed=0;
    }else ped.collisionWait=undefined;
    const actor=ped?.body??sim.playerBody;
    const gap=()=>ramp.contactShape(probe,actor.translation(),actor.rotation(),.04)?.distance;
    const initial=gap();
    let count=0;
    crowd.onCarPedCollision=(striker:unknown,id:number)=>{if(striker===plane&&id===ped?.collider.handle)count++;};
    // As in main, both pedestrian paths sample the 08A4 change before the
    // plane's next control tick. Check CJ's impulse before ground control.
    const tick=()=>{
     crowd.beforeStep(dt,[]);
     if(player)count+=carsStrikePlayer(sim,[plane]).length;
     const vertical=sim.player.verticalSpeed;
     plane.beforeStep(dt,controls);
     sim.world.step();crowd.afterStep();plane.afterStep();
     return {count,vertical,push:player?sim.collisionPush.z:ped.impulse.z,
      health:(ped??sim.player).health,rampDistance:surface().timeOfImpact};
    };
    plane.controlMovingComponent((2500-step+.5)/2500);
    const contact=gap(),velocity=body.linvel(),first=tick(),rest=gap(),next=tick();
    return {angle:plane.movingComponent.angle,face,material:mesh.materials[face],materials:[...new Set(mesh.materials)].sort(),
     initial,contact,rest,first,next,velocity,drift:body.translation().z-start.z};
   }finally{crowd.dispose();plane.dispose();sim.dispose();}
  };
  return {npc:[await trial(100,false),await trial(101,false)],cj:[await trial(100,true),await trial(101,true)]};
 });
 console.log('Andromada vs pedestrians',JSON.stringify(results));
 for(const pair of [results.npc,results.cj]){
  const [raised,jump]=pair;
  expect(pair.map(s=>s.angle)).toEqual([2400,2399]);
  for(const s of pair){
   expect(s.materials).toEqual([63,65]);
   expect(s.material).toBe(65);
   expect(s.initial).toBeCloseTo(.008,3);
   expect(s.contact).toBeLessThan(-.06);
   expect(s.rest).toBeLessThan(0);
   expect(s.next.rampDistance).toBe(s.first.rampDistance);
   expect(s.next.health).toBe(s.first.health);
   expect(s.velocity).toEqual({x:0,y:0,z:0});
   expect(s.drift).toBe(0);
  }
  expect(jump.first).toMatchObject({count:0,push:0,vertical:0});
  expect(jump.next.count).toBe(0);
  expect(raised.first.count).toBe(1);
  expect(raised.next.count).toBe(1);
 }
 // The lip knocks the NPC down. CJ receives an upward impulse.
 expect(results.npc[0].first.health).toBeLessThan(100);
 expect(results.npc[1].first.health).toBe(100);
 expect(results.cj[0].first.health).toBe(100);
 expect(results.cj[0].first.vertical).toBeGreaterThan(4);
 expect(results.cj[0].first.push).toBeGreaterThan(.8);
 expect(results.cj[0].next.vertical).toBe(results.cj[0].first.vertical);
});
