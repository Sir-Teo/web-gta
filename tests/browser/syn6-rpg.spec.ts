import {test,recordScenario,scenarioTimeout,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {endStoryMission} from './freeRoam';
import {missionBotTick} from './missionBot';

function firingCheckpoint(handle:number,radii:number[]){
 const g=(window as any).__game,w=g.missionForProfiling().runtime.world,p=w.vehiclePosition(handle),v=w.getCarSpeedVector(handle),heading=Math.atan2(v.y,v.x),R=g.RAPIER;
 for(const radius of radii)for(let i=0;i<16;i++){
  const a=heading+i/16*Math.PI*2,x=p.x+Math.cos(a)*radius,y=p.y+Math.sin(a)*radius,z=g.groundAt(x,-y,p.z+10);
  if(z===null||!Number.isFinite(z)||Math.abs(z-p.z)>25)continue;
  const from={x,y:z+1.3,z:-y},dx=p.x-x,dy=p.z+.6-from.y,dz=-p.y-from.z,l=Math.hypot(dx,dy,dz);
  if(g.sim.world.castRay(new R.Ray(from,{x:dx/l,y:dy/l,z:dz/l}),l,true,R.QueryFilterFlags.ONLY_FIXED))continue;
  return {x,y,z};
 }
}

test('SYN6 original RPG combat reaches mission passed, rewards and cleanup',async({page})=>{
 test.setTimeout(scenarioTimeout(300000));const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:scenarioTimeout(120000)});await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:scenarioTimeout(90000)});await endStoryMission(page);
 await recordScenario(page,62,'player travel, health/wanted and RPG aim');
 const before=await page.evaluate(()=>{const g=(window as any).__game,r=g.missionForProfiling().runtime,before={money:g.sim.money,respect:r.game.stats.get(224)};r.loadAndLaunchMission(62);return before;});
 await page.waitForFunction(()=>{const t=(window as any).__game.missionForProfiling().runtime.active.find((s:any)=>s.thread.name==='SYN6')?.thread;return t?.locals.getInt32(84*4,true)===-13;},undefined,{timeout:scenarioTimeout(120000)});
 // Only CJ moves: the original debug approach and stair trigger preserve creation/pickup/blip order.
 await page.evaluate(()=>{const w=(window as any).__game.missionForProfiling().runtime.world;w.loadScene(-1704.324,637.513,23.896);w.setPedCoordinates(1,-1704.324,637.513,23.896);});
 await page.waitForFunction(()=>{const t=(window as any).__game.missionForProfiling().runtime.active.find((s:any)=>s.thread.name==='SYN6')?.thread;return t?.locals.getInt32(60*4,true)===0;},undefined,{timeout:scenarioTimeout(30000)});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1683.820,686.513,23.969));
 await page.waitForFunction(()=>{const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.active.find((s:any)=>s.thread.name==='SYN6')?.thread;r.world.setPedHealth(1,100);if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();return t?.locals.getInt32(60*4,true)===8;},undefined,{timeout:scenarioTimeout(60000)});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1688.860,695.308,29.345));
 await page.waitForFunction(()=>{const t=(window as any).__game.missionForProfiling().runtime.active.find((s:any)=>s.thread.name==='SYN6')?.thread;return t?.locals.getInt32(65*4,true)===2;},undefined,{timeout:15000});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(1,35));
 await page.locator('canvas').first().hover();await page.mouse.down({button:'right'});
 await page.waitForFunction(()=>{const w=(window as any).__game.weapons();return w.firstPerson==='rocket'&&w.ready;},undefined,{timeout:15000});
 // A controlled grounded firing checkpoint ahead of the live aircraft; NPCs and playback are untouched.
 await page.evaluate(`window.__syn6FiringCheckpoint=${firingCheckpoint.toString()}`);
 const setup=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.active.find((s:any)=>s.thread.name==='SYN6').thread,h=t.locals.getInt32(149*4,true);
  const player=(window as any).__syn6FiringCheckpoint(h,[20,25,35,45]);
  if(!player)throw new Error('No grounded clear firing checkpoint');
  r.world.setPedCoordinatesDontWarpGang(1,player.x,player.y,player.z);
  return{handle:h,health:r.world.vehicleHealth(h),appearance:r.world.vehicleAppearance(h),ammo:r.world.pedWeaponAmmo(1,35),player};
 });
 expect(setup.appearance).toBe(3);expect(setup.health).toBe(1500);expect(setup.ammo).toBeGreaterThan(0);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().player.grounded&&g.weapons().firstPerson==='rocket'&&g.weapons().ready;},undefined,{timeout:10000});
 await page.evaluate(`window.__missionBotTick=${missionBotTick.toString()}`);
 const timeline:any[]=[];let hit:any,aimHeld=true,launched=false;
 for(let tick=0;tick<600;tick++){
  await page.waitForTimeout(100);
  const state=await page.evaluate(({h,reposition})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;r.world.setPedHealth(1,100);g.setWantedLevel(0);
   // Reacquire from a clear firing position after a miss. The
   // helicopter stays on its recording and the RPG still has to hit it.
   if(reposition&&!g.weapons().projectiles.length&&r.world.pedWeaponAmmo(1,35)>0&&
      r.world.vehicleHealth(h)>700&&!g.state().terrainHold){
    const point=(window as any).__syn6FiringCheckpoint(h,[20,25,35]);
    if(point)r.world.setPedCoordinatesDontWarpGang(1,point.x,point.y,point.z);
   }
   const action=(window as any).__missionBotTick(.1);
   return{action,health:r.world.vehicleHealth(h),weapon:r.world.vehicleLastWeaponDamage(h),player:r.world.vehicleWasDamagedByPed(h,1),ammo:r.world.pedWeaponAmmo(1,35),launched:g.weapons().projectiles.some((p:any)=>p.weapon===35&&p.byPlayer),skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
  },{h:setup.handle,reposition:tick>0&&tick%40===0});
  timeline.push({tick,...state});launched||=state.launched;
  const aim=!!state.action?.aimRpg;if(aim!==aimHeld){if(aim)await page.mouse.down({button:'right'});else await page.mouse.up({button:'right'});aimHeld=aim;}
  if(state.health<=700&&state.player&&state.weapon===51){hit=state;break;}
 }
 await page.mouse.up({button:'right'});await page.screenshot({path:'artifacts/syn6-rpg-hit.png'});
 if(!hit)writeFileSync('artifacts/syn6-rpg-miss.json',JSON.stringify({setup,timeline,errors}));
 expect(launched).toBe(true);expect(hit,'the original helicopter receives a player-attributed RPG blast').toBeDefined();expect(hit.ammo).toBeLessThan(setup.ammo);expect(hit.skipped).toEqual([]);expect(hit.gaveUp).toEqual([]);
 // Finish through the live rifle simulation, moving to another firing position if the helicopter leaves this one.
 const finish:any[]=[];let final:any;
 await page.evaluate(()=>{const w=(window as any).__game.missionForProfiling().runtime.world;w.givePedWeapon(1,31,500);w.setPedCurrentWeapon(1,31);});
 for(let tick=0;tick<400;tick++){
  await page.waitForTimeout(100);
  const state=await page.evaluate(({h,canMove})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,t=r.active.find((s:any)=>s.thread.name==='SYN6')?.thread;
   if(!t)return{ended:true,passed:r.game.missionPassedKey,money:g.sim.money,respect:r.game.stats.get(224),rocketAmmo:r.world.pedWeaponAmmo(1,35),control:m.playerControl,frozen:g.sim.playerFrozen,skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
   r.world.setPedHealth(1,100);g.setWantedLevel(0);
   const stage=t.locals.getInt32(60*4,true),health=r.world.vehicleHealth(h);
   if(stage===99||health<=0)return{ended:false,stage,health};
   const p=m.vehicles.entity(h).car.body.collider(0).translation(),q=g.sim.player.position,eye={...q,y:q.y+1.3};
   const dx=p.x-eye.x,dy=p.y-eye.y,dz=p.z-eye.z,range=Math.hypot(dx,dy,dz),R=g.RAPIER;
   const ray=new R.Ray(eye,{x:dx/range,y:dy/range,z:dz/range});
   const blocked=!!g.sim.world.castRay(ray,range,true,R.QueryFilterFlags.ONLY_FIXED,undefined,g.sim.playerCollider,g.sim.playerBody);
   if(range>70||blocked){
    const checkpoint=canMove&&!g.state().terrainHold&&(window as any).__syn6FiringCheckpoint(h,[25,35,45]);
    if(checkpoint)r.world.setPedCoordinatesDontWarpGang(1,checkpoint.x,checkpoint.y,checkpoint.z);
    return{ended:false,stage,health,range,blocked,checkpoint};
   }
   const fired=g.sim.player.grounded&&g.fireAt(p.x,p.y,p.z);
   return{ended:false,stage,health,range,blocked,fired};
  },{h:setup.handle,canMove:tick%10===0});
  finish.push({tick,...state});if(state.ended){final=state;break;}
 }
 writeFileSync('artifacts/syn6-rpg.json',JSON.stringify({before,setup,timeline,finish,final},null,2));await page.screenshot({path:'artifacts/syn6-rpg-result.png'});
 // Stage 99 is the authored crash command. The next pass can remove the aircraft in the same tick it is wrecked.
 expect(finish.some(s=>s.stage===99&&s.health<260)).toBe(true);expect(final,'the original mission reaches its result').toBeDefined();expect(final.passed).toBe('SYND_6');expect(final.money).toBe(before.money+18000);expect(final.respect).toBe(before.respect+50);expect(final.rocketAmmo).toBe(0);expect(final.control).toBe(true);expect(final.frozen).toBe(false);expect(final.skipped).toEqual([]);expect(final.gaveUp).toEqual([]);expect(errors).toEqual([]);
});

test.describe('Toreno’s Last Flight',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('bring down the helicopter with the helipad launcher from the Pier 69 save',async({page},info)=>{
  const resume=process.env.SWEEP_FLIGHT_FROM;
  test.skip(!resume,'Supply the Pier 69 save');
  test.setTimeout(scenarioTimeout(340000));
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const start=await loadCountryside(page,resume!);
  expect(start).toMatchObject({pass:'SYND_5',passes:49,syndStage:8,garageMarker:{sprite:43}});
  await page.evaluate(`window.__syn6FiringCheckpoint=${firingCheckpoint.toString()}`);
  await visit(page,'SYN6',start.garageMarker!.position,62,'Pier 69 save. Assisted travel to the stairs, pickup and clear firing positions. Assisted aim.');
  let last='',next=0;
  const seen=new Set<string>();
  await expect.poll(async()=>{
   const s=await page.evaluate(()=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.flightReplay??={};
    const t=r.active.find(({thread}:any)=>thread.name==='SYN6')?.thread;
    const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs();
    const state=g.state(),p=w.pedPosition(1),stage=i(60),pickup=i(65),id=i(149);
    const ready=!!t&&m.playerControl&&!state.terrainHold&&state.fadeAlpha===0;
    const vehicle=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id);
    const heli=vehicle&&{id,...w.vehiclePosition(id),hp:w.vehicleHealth(id),speed:w.getCarSpeedVector(id),
     model:vehicle.modelId,player:w.vehicleWasDamagedByPed(id,1),weapon:w.vehicleLastWeaponDamage(id)};
    const gun=w.pedActiveWeapon(1)?.type,ammo=w.pedWeaponAmmo(1,35),aiming=g.weapons().aiming;
    let action='',aim=false;
    const move=(key:string,x:number,y:number,z:number)=>{
     w.setPedCoordinatesDontWarpGang(1,x,y,z);h[key]=now;action=key;
    };
    const launched=g.weapons().projectiles.some((q:any)=>q.weapon===35&&q.byPlayer);
    if(ready&&i(84)===-13&&!h.street){
     w.loadScene(-1704.324,637.513,23.896);
     move('street',-1704.324,637.513,23.896);
    }else if(ready&&h.street&&stage===0&&!h.stairs)move('stairs',-1683.820,686.513,23.969);
    else if(ready&&stage===8&&!h.pad)move('pad',-1688.860,695.308,29.345);
    else if(ready&&h.pad&&pickup===2&&heli&&stage!==99&&heli.hp>=260&&ammo>0){
     if(gun!==35)w.setPedCurrentWeapon(1,35);
     else if(!aiming)aim=true;
     else if(!launched&&(!h.position||now-h.position>3600)){
      const q=(window as any).__syn6FiringCheckpoint(id,[25,30,35,45]);
      if(q)move('position',q.x,q.y,q.z);
     }else if(!launched&&g.sim.player.grounded&&g.weapons().firstPerson==='rocket'&&g.weapons().ready){
      // Lead the recorded helicopter using the same rocket flight estimate as the mission sweep.
      const v=heli.speed,eye=g.sim.player.position;
      let x=heli.x,y=heli.y,z=heli.z,flight=0;
      for(let j=0;j<6;j++){
       flight=(Math.sqrt(400+40*Math.hypot(x-eye.x,y+eye.z,z-eye.y-1.3))-20)/20;
       x=heli.x+v.x*flight;y=heli.y+v.y*flight;z=heli.z+v.z*flight;
      }
      if(flight<2.8&&g.fireAt(x,z,-y))action='fire';
     }
    }
    return {now,active:!!t,ip:t&&t.ip-t.base,ready,stage,step:i(84),pickup,action,aim,heli,p,gun,ammo,aiming,launched,
     hp:g.sim.player.health,wanted:r.game.wanted.level,cue:r.game.messages.briefs[0]?.key,pass:r.game.missionPassedKey,
     faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
   });
   const key=[s.ready,s.stage,s.step,s.pickup,s.heli?.hp,s.gun,s.aiming,s.launched,s.cue].join('/');
   if(!s.active||s.action||s.aim||key!==last||s.now>next){console.log('FLIGHT',JSON.stringify(s));last=key;next=s.now+3000;}
   expect(s.faults).toEqual([]);
   expect(s.hp).toBeGreaterThan(0);
   if(s.aim)await page.getByRole('button',{name:'Aim',exact:true}).tap();
   if(s.ammo===60)seen.add('rockets');
   if(s.launched)seen.add('launched');
   if(s.heli?.player&&s.heli.weapon===51&&s.heli.hp<=700)seen.add('blast');
   if(s.stage===99)seen.add('crash');
   if(s.action&&!seen.has(s.action)){
    seen.add(s.action);
    await page.screenshot({path:info.outputPath(s.action+'.png')});
   }
   return !s.active;
  },{timeout:scenarioTimeout(270000),intervals:[100]}).toBe(true);
  await finishScenario(page);
  expect([...seen]).toEqual(expect.arrayContaining(['street','stairs','pad','rockets','position','fire','launched','blast','crash']));
  const after=await campaign(page);
  expect(after).toMatchObject({pass:'SYND_6',syndStage:9,passes:50,progress:start.progress+1,cash:start.cash+18000,
   respect:start.respect+50,control:true,errors:[],skips:[],faults:[]});
  // SYN6 removes the launcher. The disc should work without manually
  // turning off the touch aim that was used to fire the last rocket.
  expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,35))).toBe(0);
  await checkpoint(page,info,'flight',after.doherty!);
  expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,35))).toBe(0);
  expect(errors).toEqual([]);
 });
});
