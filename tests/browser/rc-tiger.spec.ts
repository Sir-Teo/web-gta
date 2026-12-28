import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('RC Tiger fires on held car-gun input only while controlled and detonation is off',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.weapons().inventory.give(38,173);
  // ZERO4's scripted opponents do not use player input. Give CJ a 564 with the real
  // 046E handler, bracketed by 048A off and on, stopping at WAIT between commands.
  const float=(x:number)=>[6,...new Uint8Array(new Float32Array([x]).buffer)],wait=[1,0,1,0x60,0xea,0,0];
  const code=[0x8a,4,4,0,0x6e,4,4,0,...float(2491),...float(-1668),...float(13.5),...float(0),5,52,2,...wait,0x8a,4,4,1,...wait];
  g.tigerThread=r.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),id=m.runtime.world.getRemoteControlledCar(0);
  return g.tigerThread.wakeTime&&m.vehicles.entity(id)?.remoteControlled&&g.weapons().fx?.effects&&!g.state().terrainHold;
 },undefined,{timeout:45000});
 const before=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,r=g.render(),w=g.weapons(),effects=w.fx.effects;
  const id=world.getRemoteControlledCar(0),car=m.vehicles.entity(id),trace=w.onTrace,sound=w.onSound,shot=effects.gunshot,after=r.afterRender;
  // See even one-frame lights on a slow renderer. The engine caps a wall-clock step at 100 ms.
  world.setTimeScale(.15);world.setPlayerControl(0,false);
  const log=g.tiger={traces:[] as any[],audio:[] as any[],smoke:[] as any[],lights:[] as any[]};
  const native=(p:any)=>[p.x,-p.z,p.y];
  w.onTrace=(a:any,b:any,source:string)=>{
   const p=car.worldPoint({x:0,y:.5,z:.2}),u=car.body.linvel();
   log.traces.push({source,ms:g.gameTimeMs(),at:native(a),center:native(car.body.translation()),expected:[p.x+u.x/30,-p.z-u.z/30,p.y+u.y/30]});
   trace?.(a,b,source);
  };
  w.onSound=(event:string,weapon:number,p:any,source:string,owner:any)=>{
   if(event==='fire')log.audio.push({weapon,at:native(p),source,tracked:owner?.id==='vehicle:'+car.body.handle,live:owner&&native(owner.position())});
   sound?.(event,weapon,p,source,owner);
  };
  effects.gunshot=(...args:any[])=>{
   const systems=shot.apply(effects,args);
   log.smoke.push({at:[...args[0]],created:!!systems?.[1]});return systems;
  };
  r.afterRender=()=>{
   for(const l of r.pointLights.lights)if(l.radius===3)log.lights.push({round:log.traces.length,at:[...l.position],color:[...l.color],shadow:l.castExtraShadows});
   after?.();
  };
  g.finishTiger=()=>{w.onTrace=trace;w.onSound=sound;effects.gunshot=shot;r.afterRender=after;world.setTimeScale(1);};
  return {id,model:car.modelId,occupied:car.occupied,disabled:m.remote.detonateDisabled,hp:g.state().player.health,ammo:w.inventory.ammo.get(38)};
 });
 expect(before).toMatchObject({model:564,occupied:false,disabled:true,ammo:{clip:173,reserve:0}});
 const wait=(ms:number)=>page.evaluate(async ms=>{
  const g=(window as any).__game,end=g.gameTimeMs()+ms;
  while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
 },ms);
 const press=async(ms:number)=>{
  await page.keyboard.down('ControlLeft');await wait(ms);await page.keyboard.up('ControlLeft');await wait(120);
  return page.evaluate(()=>(window as any).__game.tiger.traces.length as number);
 };
 const blocked=await press(140);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,true));
 const held=await press(375),fresh=await press(90);
 const alive=await page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(id);
  g.tigerThread.wakeTime=0;
  return {hp:m.runtime.world.vehicleHealth(id),exploded:m.remote.afterExplosion,last:g.weapons().vehicleGunTimes.get(v)};
 },before.id);
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().remote.detonateDisabled);
 const enabled=await press(90);
 const result=await page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling();g.finishTiger();
  return {...g.tiger,hp:m.runtime.world.vehicleHealth(id),exploded:m.remote.afterExplosion};
 },before.id);
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.world.isPlayerInRemoteMode(0),undefined,{timeout:15000});
 const back=await page.evaluate(()=>{
  const g=(window as any).__game;
  return {hp:g.state().player.health,ammo:g.weapons().inventory.ammo.get(38),faults:g.state().subsystemFaults};
 });
 expect(errors).toEqual([]);expect(back).toEqual({hp:before.hp,ammo:before.ammo,faults:[]});
 expect(blocked).toBe(0);expect(alive.exploded).toBe(false);expect(alive.hp).toBeGreaterThan(0);
 expect(enabled).toBe(fresh);expect(result.exploded).toBe(true);expect(result.hp).toBe(0);
 expect(held).toBeGreaterThanOrEqual(4);expect(fresh).toBeGreaterThan(held);
 const {traces,audio,smoke,lights}=result;
 expect(alive.last).toBeGreaterThan(0);expect(audio).toHaveLength(fresh);
 expect(smoke).toHaveLength(Math.floor(fresh/2));
 for(const [i,t] of traces.entries()){
  expect(t.source).toBe('aircraft');
  if(i>0)expect(t.ms-traces[i-1].ms).toBeGreaterThan(60);
  expect(t.at).toEqual(t.expected.map((x:number)=>expect.closeTo(x,3)));
  expect(audio[i]).toEqual({weapon:38,source:'vehicle',at:t.center,tracked:true,live:t.center});
  if(i%2===0)expect(lights.some((l:any)=>l.round===i+1)).toBe(false);
  else{
   const at=t.at.map((x:number)=>expect.closeTo(x,3));
   expect(smoke[i>>1]).toEqual({at,created:true});
   expect(lights).toContainEqual({round:i+1,at,color:[.25,expect.closeTo(.22,6),0],shadow:false});
  }
 }
});
