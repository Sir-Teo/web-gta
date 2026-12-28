import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('response helicopters spawn airborne and face the player even without a runway',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{responseHeliSpawn},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/simulation/nativeHeliDispatch.ts',
   '/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  const fleet=new WorldFleet(sim,new THREE.Scene(),{records:new Map(),rows:[],audio:{byId:new Map(),warnings:[]}},undefined,base);
  try{
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,1,10).setTranslation(250,89,0));
   sim.world.step();
   const samples=[];
   for(const [model,draw] of [[497,0],[488,64]]){
    const p=responseHeliSpawn({x:0,y:10,z:0},draw);
    const h=await fleet.spawnPlane(model,p.x,p.z,p.heading,undefined,p.y);
    const pos=h.body.translation(),forward=new THREE.Vector3(0,0,-1).applyQuaternion(h.body.rotation());
    samples.push({grounded:h.grounded,retractable:h.retractableGear,y:pos.y,radius:Math.hypot(pos.x,pos.z),
     towardPlayer:-(pos.x*forward.x+pos.z*forward.z)/250});
   }
   return samples;
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result).toEqual([110,60].map(y=>({grounded:false,retractable:false,y,
  radius:expect.closeTo(250,3),towardPlayer:expect.closeTo(1,5)})));
});

for(const sample of [
 {name:'Enforcer',stars:4,model:427,officer:'swat',weapon:28,crew:4,armour:50,roll:.9,assets:[427,'swat',497,488],footCap:6,carCap:2},
 {name:'Barracks',stars:6,model:433,officer:'army',weapon:31,crew:2,armour:100,roll:.1,assets:[432,433,'army'],footCap:10,carCap:3},
 {name:'Rhino',stars:6,model:432,officer:'army',weapon:31,crew:1,armour:100,roll:.9,assets:[432,433,'army'],footCap:10,carCap:3},
] as const)test(`${sample.stars}-star free roam dispatches ${sample.name} with its native crew`,async({page})=>{
 test.setTimeout(240000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.snapshot().ready&&g.sim.player.grounded;
 },undefined,{timeout:45000});
 await page.evaluate(roll=>{
  const g=(window as any).__game,p=g.police();
  // Hold publication until the wanted tier's assets are resident; select a specific dispatch draw.
  p.nextCheck=Infinity;p.random=()=>roll;
  g.sim.playerCanBeDamaged=false;
 },sample.roll);
 if(sample.stars===4){
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.disableStreaming=true;});
  await page.keyboard.type('OSRBLHH',{delay:25});
  await page.keyboard.type('OSRBLHH',{delay:25});
 }else await page.keyboard.type('LJSPQK',{delay:25});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().wanted.level)).toBe(sample.stars);
 if(sample.stars===4){
  const clock=()=>page.evaluate(()=>(window as any).__game.gameTimeMs());
  const before=await clock();
  await expect.poll(clock).toBeGreaterThan(before+300);
  expect(await page.evaluate(assets=>{
   const p=(window as any).__game.police();
   return {requested:assets.filter(model=>p.responseModels.has(model)),helis:p.helis.length};
  },[...sample.assets])).toEqual({requested:[],helis:0});
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.disableStreaming=false;});
 }
 await page.waitForFunction(assets=>{
  const p=(window as any).__game.police();
  return assets.every(model=>p.responseResident(model));
 },[...sample.assets],{timeout:45000});
 const airframes=()=>page.evaluate(()=>(window as any).__game.police().helis.map((h:any)=>h.modelId).sort((a:number,b:number)=>a-b));
 if(sample.stars===4){
  await expect.poll(airframes,{timeout:45000}).toEqual([497]);
  // UpdateHelis fills only one slot per check, and uses the simulation clock for the next deadline.
  const deadline=await page.evaluate(()=>(window as any).__game.police().nextHeliAt);
  await expect.poll(airframes,{timeout:90000}).toEqual([488,497]);
  expect(await page.evaluate(()=>(window as any).__game.gameTimeMs())).toBeGreaterThan(deadline);
 }
 const start=await page.evaluate(()=>{
  const g=(window as any).__game;
  g.police().nextCheck=0;
  return {...g.sim.player.position};
 });
 await page.keyboard.down('KeyW');
 try{
  await page.waitForFunction(start=>{
   const p=(window as any).__game.sim.player.position;
   return Math.hypot(p.x-start.x,p.z-start.z)>1;
  },start,{timeout:10000});
 }finally{await page.keyboard.up('KeyW');}
 const response=await page.waitForFunction(model=>{
  const g=(window as any).__game,p=g.police(),u=p.units.find((u:any)=>u.car.modelId===model&&u.mission==='far'&&!u.leaving.length&&u.seats[0]);
  if(!u)return false;
  const driver=p.driverOf(u.car);
  return {model:driver.model,armour:driver.officer.vitals.armour,weapon:driver.officer.weapon,
   scriptWeapon:p.exposeSeat(u,0).weapon,crew:u.seats.filter(Boolean).length,siren:u.siren,shotgunSeat:u.shotgunSeat??null,
   footCap:p.law.native.maxCopsInPursuit,carCap:p.law.native.maxCopCarsInPursuit};
 },sample.model,{timeout:45000});
 expect(await response.jsonValue()).toMatchObject({model:sample.officer,armour:sample.armour,weapon:sample.weapon,
  scriptWeapon:sample.weapon,crew:sample.crew,siren:false,shotgunSeat:sample.model===433?0:null,footCap:sample.footCap,carCap:sample.carCap});
 if(sample.stars===4){
  const delayedWreck=await page.evaluate(()=>{
   const h=(window as any).__game.police().helis.find((h:any)=>h.modelId===488);
   h.damage(10000,51);
   return h.health===0&&!h.wrecked&&h.bombTimerMs>0;
  });
  expect(delayedWreck).toBe(true);
  await expect.poll(airframes,{timeout:90000}).toEqual([497,497]);
 }
});
