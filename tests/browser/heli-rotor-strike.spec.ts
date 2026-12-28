import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_PEOPLE_YOUVE_WASTED} from '../../src/engine/ScmGameState';

test('a piloted Maverick hits a skinned pedestrian at blade height and credits the aircraft once',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const state=await page.evaluateHandle(stat=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const pos={x:p.x,y:-p.z,z:p.y+22};
  const vehicle=m.vehicles.create(487,pos,0);
  const people=Array.from({length:4},()=>m.peds.create(4,'MALE01',pos));
  const heli=()=>m.vehicles.entity(vehicle);
  const health=()=>people.map(h=>w.pedHealth(h));
  const kills=()=>m.runtime.game.stats.get(stat);
  return {g,m,w,vehicle,people,heli,health,kills};
 },STAT_PEOPLE_YOUVE_WASTED);
 await page.waitForFunction(({m,heli,people})=>heli()&&people.every(h=>m.peds.entity(h)?.view.hasHitSpheres),state);
 // Freeze the aircraft above the street with no pilot. Use the shipped model's
 // rotor plane, 2.55 m up and 5.72 m in radius, independently of the hit code.
 const start=await state.evaluate(({g,m,w,vehicle,people,heli,kills})=>{
  w.freezeVehiclePosition(vehicle,true);
  w.setHeliBladesFullSpeed(vehicle);
  const positions=[[4,1.55],[-4,1.55],[7,1.55],[-3,-.25]];
  for(const [i,h] of people.entries()){
   const [x,z]=positions[i],feet=heli().worldPoint({x,y:0,z});
   w.freezePedPosition(h,true);
   w.setPedCoordinates(h,feet.x,-feet.z,feet.y);
   w.setPedHealth(h,100);m.peds.setArmour(h,0);
   w.setPedProofs(h,{bullet:false,fire:false,explosion:false,collision:i===1,melee:false});
  }
  return {kills:kills(),now:g.gameTimeMs()};
 });
 await expect.poll(()=>state.evaluate(({g})=>g.gameTimeMs())).toBeGreaterThan(start.now+250);
 expect(await state.evaluate(({health})=>health())).toEqual([100,100,100,100]);
 const samples=await state.evaluateHandle(({g,w,vehicle})=>{
  const crowd=g.pedestrians(),strike=crowd.rotorStrike,frames:number[]=[];
  crowd.rotorStrike=function(...args:unknown[]){frames.push(g.gameFrame());return strike.apply(this,args);};
  w.warpPedIntoCar(1,vehicle);w.setHeliBladesFullSpeed(vehicle);
  return {frames,restore:()=>{crowd.rotorStrike=strike;}};
 });
 await page.waitForFunction(({health})=>health()[0]===0,state,{timeout:15000});
 const result=await state.evaluate(({w,people,vehicle,health,kills,heli,g})=>({
  health:health(),kills:kills(),source:w.pedLastDamagedBy(people[0])?.vehicle===vehicle,
  weapon:w.pedLastWeaponDamage(people[0]),piloted:heli().occupied,now:g.gameTimeMs(),
 }));
 await expect(page.locator('.flight-instruments')).toContainText('Space hover');
 await expect(page.locator('.flight-instruments')).not.toContainText(/gear/i);
 expect(result).toMatchObject({health:[0,100,100,100],kills:start.kills+1,source:true,weapon:50,piloted:true});
 await expect.poll(()=>state.evaluate(({g})=>g.gameTimeMs())).toBeGreaterThan(result.now+300);
 expect(await state.evaluate(({kills})=>kills())).toBe(start.kills+1);
 const frames=await samples.evaluate(({restore,frames})=>{restore();return frames;});
 expect(frames.length).toBeGreaterThan(5);
 expect(new Set(frames).size).toBe(frames.length);
 expect(errors).toEqual([]);
});

test('a moving main rotor clips a script prop and a parked vehicle, with one response per solid body',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const state=await page.evaluateHandle(async()=>{
  const audio='/src/audio/native/NativeCollisionAudio.ts';
  const {NativeCollisionAudio}=await import(/* @vite-ignore */ audio);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const pos={x:p.x,y:-p.z,z:p.y+22},objects=m.runtime.game.objects;
  const vehicle=m.vehicles.create(487,pos,0);
  const other=m.vehicles.create(411,{...pos,x:pos.x+15},0);
  const box=objects.create('cardboardbox',{...pos,x:pos.x-14},{external:false,missionCleanup:false});
  const heli=()=>m.vehicles.entity(vehicle),car=()=>m.vehicles.entity(other);
  const prop=()=>g.scriptObjectViews().bodyOf(box.handle);
  const samples:{body:number;frame:number;speed:number}[]=[];
  const sparks:number[]=[];
  const sounds:number[]=[],audioClass=NativeCollisionAudio.prototype,report=audioClass.reportCollision;
  audioClass.reportCollision=function(a:any,b:any,...rest:unknown[]){
   if(a.key===heli()&&a.surface===64&&b.surface===63)sounds.push(g.gameTimeMs());
   return report.call(this,a,b,...rest);
  };
  return {g,m,w,vehicle,other,box,objects,heli,car,prop,samples,sparks,sounds};
 });
 // Android's unsigned comparison against nextSound−2000 also treats the
 // first two seconds of the game as a clock reset. Test steady-state audio.
 await page.waitForFunction(({g,heli,car,prop})=>g.gameTimeMs()>2000&&heli()&&car()&&prop()&&g.worldFx().effects?.statics.prt_spark,state);
 const start=await state.evaluate(({g,w,vehicle,other,box,objects,heli,prop,samples,sparks})=>{
  w.freezeVehiclePosition(vehicle,true);w.freezeVehiclePosition(other,true);
  w.warpPedIntoCar(1,vehicle);w.setHeliBladesFullSpeed(vehicle);
  const h=heli(),hit=h.hitRotorSolids,system=g.worldFx().effects.statics.prt_spark,emit=system.addParticle;
  let striking=false;
  h.hitRotorSolids=function(disk:any,contacts:any[],...rest:unknown[]){
   striking=true;
   try{hit.call(this,disk,contacts,...rest);}finally{striking=false;}
   for(const contact of contacts)samples.push({body:contact.collider.parent().handle,frame:g.gameFrame(),speed:h.rotorSpeed});
  };
  system.addParticle=function(...args:unknown[]){if(striking)sparks.push(g.gameFrame());return emit.apply(this,args);};
  const at=h.worldPoint({x:-4,y:0,z:2.55}),original=box.objectType;
  box.objectType=3;
  objects.setPosition(box.handle,{x:at.x,y:-at.z,z:at.y});
  return {at,original,handle:prop().handle,now:g.gameTimeMs()};
 });
 await expect.poll(()=>state.evaluate(({g})=>g.gameTimeMs())).toBeGreaterThan(start.now+350);
 const temporary=await state.evaluate(({prop,heli,samples})=>({x:prop().translation().x,speed:heli().rotorSpeed,contacts:samples.length}));
 expect(temporary.x).toBeCloseTo(start.at.x,2);
 expect(temporary.speed).toBeCloseTo(.22,5);
 expect(temporary.contacts).toBe(0);
 await state.evaluate(({box},type)=>{box.objectType=type;},start.original);
 await page.waitForFunction(({samples,sparks,sounds})=>samples.length>=3&&sparks.length>=16&&sounds.length>=2,state,{timeout:10000});
 const first=await state.evaluate(({samples,sparks,sounds})=>({hits:samples.slice(),sparks:sparks.slice(),sounds:sounds.slice()}));
 expect(first.hits.every(h=>h.body===start.handle&&Math.abs(h.speed-.15)<1e-6)).toBe(true);
 const frames=new Set(first.hits.map(h=>h.frame));
 expect(frames.size).toBe(first.hits.length);
 for(const frame of new Set(first.sparks)){
  expect(frames.has(frame)).toBe(true);
  expect(first.sparks.filter(n=>n===frame)).toHaveLength(16);
 }
 expect(first.sounds[1]-first.sounds[0]).toBeGreaterThan(150);
 // Move the prop clear and align the other vehicle's first native sphere at blade height.
 const second=await state.evaluate(({g,w,vehicle,objects,box,heli,car})=>{
  const at=heli().worldPoint({x:4.8,y:0,z:2.55}),other=car(),body=other.car.body;
  objects.setPosition(box.handle,{...box.position,z:box.position.z+15});
  const center=body.collider(0).translation(),p=body.translation();
  body.setTranslation({x:p.x+at.x-center.x,y:p.y+at.y-center.y,z:p.z+at.z-center.z},true);
  w.setHeliBladesFullSpeed(vehicle);
  return {frame:g.gameFrame(),handle:body.handle,health:other.health};
 });
 await expect.poll(()=>state.evaluate(({samples},target)=>samples.filter(h=>h.body===target).length,second.handle)).toBeGreaterThan(2);
 const last=await state.evaluate(({samples,car},frame)=>({health:car().health,hits:samples.filter(h=>h.frame>frame+2)}),second.frame);
 expect(last.hits.length).toBeGreaterThan(0);
 expect(last.hits.every(h=>h.body===second.handle&&Math.abs(h.speed-.15)<1e-6)).toBe(true);
 expect(new Set(last.hits.map(h=>h.frame)).size).toBe(last.hits.length);
 expect(last.health).toBe(second.health);
 expect(errors).toEqual([]);
});

test('an RC Raider can hit a pedestrian without granting player credit or bypassing player-only protection',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const scene=await page.evaluateHandle(async stat=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
  const at={x:p.x+5,y:-p.z,z:p.y+10};
  const vehicle=m.vehicles.create(465,at,0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const heli=m.vehicles.entity(vehicle);
  const people=[-.7,.7].map((x)=>m.peds.create(4,'MALE01',{...at,x:at.x+x}));
  const read=()=>({pilot:heli.occupied,remote:heli.remoteControlled,health:people.map(h=>w.pedHealth(h)),
   player:m.runtime.game.stats.get(stat),others:m.runtime.game.stats.get(120),
   vehicle:w.pedLastDamagedBy(people[0])?.vehicle===vehicle,weapon:w.pedLastWeaponDamage(people[0])});
  return {m,w,vehicle,heli,people,read};
 },STAT_PEOPLE_YOUVE_WASTED);
 await page.waitForFunction(({m,people})=>people.every(h=>m.peds.entity(h)?.view.hasHitSpheres),scene);
 const before=await scene.evaluate(({w,vehicle,heli,people,read})=>{
  w.setEnableRcDetonate(false);w.setEnableRcDetonateOnContact(false);
  for(const [i,h] of people.entries()){
   // Rotor height 0.446 and radius 0.8304, through both characters' torsos.
   const feet=heli.worldPoint({x:i?.7:-.7,y:0,z:-.554});
   w.freezePedPosition(h,true);w.setPedCoordinates(h,feet.x,-feet.z,feet.y);
   w.setPedHealth(h,100);w.setPedInvulnerable(h,i===1);
  }
  const initial=read();
  w.takeRemoteControlOfCar(0,vehicle);w.setHeliBladesFullSpeed(vehicle);
  return initial;
 });
 await expect.poll(()=>scene.evaluate(({read})=>read()),{timeout:15000}).toMatchObject({
  pilot:false,remote:true,health:[0,100],player:before.player,others:before.others+1,vehicle:true,weapon:50,
 });
 expect(errors).toEqual([]);
});
