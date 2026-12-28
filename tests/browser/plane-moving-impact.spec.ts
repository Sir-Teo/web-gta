import {expect,test} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {endStoryMission} from './freeRoam';

for(const scenario of ['gentle','head-on','strong','separating','collision-proof'] as const){
 test(`a piloted Rustler meets a moving Infernus and retains its last weapon hit (${scenario})`,async({page},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
  await endStoryMission(page);
  const state=await page.evaluateHandle(async scenario=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
   const origin={x:p.x,y:p.y+23,z:p.z};
   const rustler=m.vehicles.create(476,{x:origin.x,y:-origin.z,z:origin.y},0);
   const infernus=m.vehicles.create(411,{x:origin.x+15,y:-origin.z,z:origin.y},0);
   await Promise.all([rustler,infernus].map(handle=>m.vehicles.whenSettled(handle)));
   const plane=m.vehicles.entity(rustler),car=m.vehicles.entity(infernus),a=plane.body,b=car.body;
   plane.damage(5,22,true);
   w.setVehicleProofs(rustler,{bullet:false,fire:false,explosion:false,collision:scenario==='collision-proof',melee:false});
   w.setVehicleStrong(rustler,scenario==='strong');
   w.warpPedIntoCar(1,rustler);
   const sample=()=>{
    const hit=plane.rotorDamageRecord;
    return {frame:g.gameFrame(),speed:a.linvel().z,carSpeed:b.linvel().z,health:plane.health,piloted:plane.occupied,
     dynamic:a.isDynamic()&&b.isDynamic(),collisionProof:!!plane.proofs?.collision,strong:plane.takeLessDamage,
     record:hit?{intensity:hit.intensity,fromCar:hit.other.parent()?.handle===b.handle}:null,
     weapon:w.vehicleLastWeaponDamage(rustler),byPlayer:w.vehicleWasDamagedByPed(rustler,1),byCar:w.vehicleWasDamagedByVehicle(rustler,infernus)};
   };
   const before=plane.beforeStep,after=plane.afterStep;
   let approach:ReturnType<typeof sample>,impact:ReturnType<typeof sample>,consumed:ReturnType<typeof sample>;
   let due=false,placed=false,touching=false;
   plane.beforeStep=function(...args:any[]){
    due=args[3];
    const result=before.apply(this,args);
    if(placed&&due){
     if(!approach)approach=sample();
     else{consumed=sample();plane.beforeStep=before;plane.afterStep=after;}
    }
    return result;
   };
   plane.afterStep=function(){
    const result=after.call(this);
    if(!placed&&!due&&a.isEnabled()&&b.isEnabled()){
     // At the frame boundary align the Rustler nose sphere (3.525 + .70)
     // and Infernus front bumper (2.54 + .35) with 2 cm of contact.
     const zero={x:0,y:0,z:0},sign=scenario==='separating'?-1:1,speed=scenario==='gentle'?1:9;
     a.setTranslation(origin,true);a.setRotation({...zero,w:1},true);
     b.setTranslation({x:origin.x+.252,y:origin.y-.029,z:origin.z-7.095},true);b.setRotation({...zero,y:1,w:0},true);
     a.setAngvel(zero,true);b.setAngvel(zero,true);
     a.setLinvel({...zero,z:-sign*speed},true);b.setLinvel({...zero,z:sign*speed},true);
     placed=true;
    }else if(approach&&!impact){
     touching=car.hasBodyContact(plane);
     impact=sample();
    }
    return result;
   };
   return {read:()=>consumed&&{approach,impact,consumed,touching}};
  },scenario);
  const trace=await (await page.waitForFunction(({read})=>read(),state,{timeout:15000})).jsonValue();
  await writeFile(info.outputPath('plane-impact.json'),JSON.stringify({scenario,trace,errors},null,2));
  const {approach,impact,consumed,touching}=trace;
  expect(errors).toEqual([]);
  expect(touching).toBe(true);
  expect(approach).toMatchObject({piloted:true,dynamic:true,collisionProof:scenario==='collision-proof',strong:scenario==='strong',record:null});
  expect(approach.health).toBeLessThan(1000);
  expect(impact.health).toBe(approach.health);
  expect(consumed).toMatchObject({frame:impact.frame+1,record:null});
  for(const state of [approach,consumed])expect(state).toMatchObject({weapon:22,byPlayer:true,byCar:false});
  if(scenario==='separating'){
   expect(approach.speed).toBeGreaterThan(approach.carSpeed);
   expect(impact.record).toBeNull();
   expect(consumed.health).toBe(approach.health);
  }else{
   expect(approach.speed).toBeLessThan(approach.carSpeed);
   expect(impact.speed).toBeGreaterThan(approach.speed);
   expect(impact.record?.fromCar).toBe(true);
   const intensity=impact.record!.intensity;
   if(scenario==='gentle'){
    expect(intensity).toBeGreaterThan(0);
    expect(intensity).toBeLessThan(25*5000/1500);
   }else expect(intensity).toBeGreaterThan(200);
   // CPlane::VehicleDamage 0x6cf49c and 0x6cf548–78. Even below the helicopter
   // threshold the Rustler takes half the scaled hit, or one sixth with SET_CAR_STRONG.
   const loss=scenario==='collision-proof'?0:intensity*(.75*2000/5000)/(scenario==='strong'?6:2);
   expect(consumed.health).toBeCloseTo(approach.health-loss,3);
  }
 });
}

test('a lethal impact sends a scripted Rustler into mission 57 until it hits the runway and explodes once',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,445,2502,17));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return Math.abs(p.position.x-445)<2&&p.grounded&&!g.state().terrainHold&&g.groundAt(410,-2502,25)!==null;
 });
 const probe=await page.evaluateHandle(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,weapons=g.weapons();
  const runway=g.groundAt(410,-2502,25),height=runway+17;
  const id=m.vehicles.create(476,{x:410,y:2502,z:height},0),car=m.vehicles.create(411,{x:425,y:2502,z:height},0);
  await Promise.all([id,car].map(handle=>m.vehicles.whenSettled(handle)));
  const plane=m.vehicles.entity(id),a=plane.body,b=m.vehicles.entity(car).body;
  const before=plane.beforeStep,after=plane.afterStep,explode=weapons.aircraftExplosion,random=plane.random;
  // Keep the independent 1.2% burning-aircraft rocket effect out of the physical crash.
  plane.random=()=>.5;
  w.planeStartsInAir(id);w.planeGotoCoords(id,410,3000,height,15,100);
  const trace:any[]=[],explosions:number[]=[];
  let due=false,placed=false;
  weapons.aircraftExplosion=function(target:any,...args:any[]){
   if(target===plane)explosions.push(g.gameFrame());
   return explode.call(this,target,...args);
  };
  plane.beforeStep=function(...args:any[]){
   due=args[3];
   return before.apply(this,args);
  };
  plane.afterStep=function(){
   const result=after.call(this);
   if(!placed&&!due&&a.isEnabled()&&b.isEnabled()){
    const zero={x:0,y:0,z:0};
    a.setTranslation({x:410,y:height,z:-2502},true);a.setRotation({...zero,w:1},true);
    b.setTranslation({x:410.252,y:height-.029,z:-2509.095},true);b.setRotation({...zero,y:1,w:0},true);
    a.setAngvel(zero,true);b.setAngvel(zero,true);
    // Carry the car across the flight path so it clears the runway below the plane.
    a.setLinvel({...zero,z:-9},true);b.setLinvel({x:8,y:0,z:9},true);
    w.setVehicleHealth(id,10);
    placed=true;
   }else if(placed){
    let onRunway=false;
    for(let i=0;!onRunway&&i<a.numColliders();i++){
     const part=a.collider(i);
     g.sim.world.contactPairsWith(part,(other:any)=>{
      if(g.terrainForProfiling().sources.get(other.handle)?.modelName!=='cn2_rnway_bit')return;
      g.sim.world.contactPair(part,other,(pair:any)=>{if(pair.numContacts())onRunway=true;});
     });
    }
    const hit=plane.rotorDamageRecord;
    trace.push({frame:g.gameFrame(),mission:plane.planePilot?.mission,controls:{...plane.autopilot},height:a.translation().y-runway,
     onRunway,vertical:a.linvel().y,fromCar:hit?.other.parent()?.handle===b.handle,intensity:hit?.intensity,crashing:plane.crashing,health:plane.health,
     wrecked:plane.wrecked,dead:w.vehicleIsDeadForScript(id),handoff:result});
   }
   return result;
  };
  return {done:()=>explosions.length&&g.gameFrame()>explosions[0]+8||trace.length>240,finish:()=>{
   plane.beforeStep=before;plane.afterStep=after;plane.random=random;weapons.aircraftExplosion=explode;
   return {trace,explosions};
  }};
 });
 await page.waitForFunction(({done})=>done(),probe,{timeout:20000});
 const {trace,explosions}=await probe.evaluate(({finish})=>finish());
 await writeFile(info.outputPath('runway-crash.json'),JSON.stringify({trace,explosions,errors},null,2));
 expect(errors).toEqual([]);
 expect(trace[0]).toMatchObject({mission:22,fromCar:true,health:10,crashing:false,wrecked:false,dead:false});
 expect(trace[0].intensity).toBeGreaterThan(10*4/(.75*2000/5000));
 const descending=trace.filter(t=>t.crashing&&!t.onRunway);
 expect(descending.length).toBeGreaterThan(10);
 for(const t of descending){
  expect(t).toMatchObject({mission:57,health:0,dead:false,wrecked:false,controls:{pitch:-.3,rudder:t.controls.roll}});
  expect(Math.abs(t.controls.throttle)).toBe(0);
  expect(Math.abs(t.controls.roll)).toBe(1);
 }
 expect(descending.at(-1).height).toBeLessThan(descending[0].height-10);
 const wrecks=trace.filter(t=>t.handoff);
 expect(wrecks).toHaveLength(1);
 expect(trace.some(t=>t.onRunway&&t.crashing&&t.vertical<0)).toBe(true);
 expect(wrecks[0]).toMatchObject({onRunway:true,crashing:false,wrecked:true,dead:true});
 expect(wrecks[0].vertical).toBeGreaterThanOrEqual(0);
 expect(explosions).toEqual([wrecks[0].frame]);
});
