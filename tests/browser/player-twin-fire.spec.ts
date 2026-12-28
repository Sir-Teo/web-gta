import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// Android 0x615328–3cc uses the right fire marker + .01 and offsets the
// left marker by half the loop. Both Hitman rows aim from frame 6.
const pistol={id:22,stat:69,name:'pistols',capacity:34,delay:197,period:394};
const uzi={id:28,stat:75,name:'Micro Uzis',capacity:100,delay:57,period:114};
type Hands={right:number;left:number};
interface Observation {
 down:number;up:number;cleared:number;before:number;sounds:number[];
 shots:{at:number;hand:string;clip:number;reserve:number;reloading:boolean;error:number;flash:Hands}[];
 frames:{blend:Hands;alpha:Hands}[];
}

async function equip(page:Page,{id,stat,capacity}:typeof pistol,loaded:number,interrupt=false){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(stat=>(window as any).__game.missionForProfiling().runtime.game.stats.set(stat,999),stat);
 await page.keyboard.press('Backquote');
 await page.locator(`[data-weapon="${id}"]`).click();
 await page.waitForFunction(id=>{
  const g=(window as any).__game,w=g.weapons();
  return w.ready&&w.inventory.selected===id&&g.sim.player.grounded&&!g.state().terrainHold;
 },id);
 await page.mouse.move(720,450);
 await page.mouse.down({button:'right'});
 const aimingAt=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
 await page.waitForFunction(start=>{
  const g=(window as any).__game;
  return g.gameTimeMs()-start>=350&&g.weapons().aiming&&g.render().nativeCharacter.aimBlend>.95;
 },aimingAt);
 const equipped=await page.evaluate(({id,loaded,capacity,interrupt})=>{
  const g=(window as any).__game,w=g.weapons(),inventory=w.inventory,world=g.missionForProfiling().runtime.world;
  const view=g.render().nativeCharacter;
  const barrel=(bone:number)=>{
   let muzzle:any;
   view.hand(bone).traverse((node:any)=>{if(node.name.toLowerCase()==='gunflash')muzzle=node;});
   return muzzle;
  };
  const barrels={right:barrel(24),left:barrel(34)};
  const position=(hand:keyof Hands)=>barrels[hand].getWorldPosition(barrels[hand].position.clone());
  const alpha=(hand:keyof Hands)=>{
   const mesh=barrels[hand].getObjectByProperty('isMesh',true);
   const material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
   return material.visible?Math.round(255*material.opacity):0;
  };
  // SET_CHAR_AMMO caps the existing clip first, then raises the reserve.
  world.setPedAmmo(1,id,loaded);
  world.setPedAmmo(1,id,loaded+capacity);
  const ammo=inventory.ammo.get(id),trace=w.onTrace,sound=w.onSound;
  const observation:Observation=g.twinFire={down:-1,up:-1,cleared:-1,shots:[],sounds:[],frames:[],before:inventory.shots};
  const render=g.render(),afterRender=render.afterRender;
  render.afterRender=()=>{
   afterRender?.();
   const blend=w.gunFlash,prev=observation.frames.at(-1)?.blend;
   if(blend.left!==prev?.left||blend.right!==prev?.right)
    observation.frames.push({blend:{...blend},alpha:{right:alpha('right'),left:alpha('left')}});
  };
  window.addEventListener('keydown',e=>{if(e.code==='ControlLeft'&&!e.repeat)observation.down=g.gameTimeMs();},true);
  window.addEventListener('keyup',e=>{if(e.code==='ControlLeft')observation.up=g.gameTimeMs();},true);
  w.onTrace=(from:unknown,to:unknown,source:string)=>{
   if(source==='player'){
    const hand:keyof Hands=w.lastHand;
    observation.shots.push({at:g.gameTimeMs(),hand,clip:ammo.clip,reserve:ammo.reserve,reloading:inventory.reloading>0,
     flash:{...w.gunFlash},error:position(hand).distanceTo(from)});
    // Run the script command after the game step that emitted the right trace.
    if(interrupt&&observation.shots.length===1)queueMicrotask(()=>{
     observation.cleared=g.gameTimeMs();
     world.clearPedTasksImmediately(1);
    });
   }
   return trace?.(from,to,source);
  };
  w.onSound=(event:string,weapon:number,...rest:unknown[])=>{
   if(event==='fire'&&weapon===id)observation.sounds.push(g.gameTimeMs());
   return sound?.(event,weapon,...rest);
  };
  return {...inventory.snapshot(),separation:position('left').distanceTo(position('right'))};
 },{id,loaded,capacity,interrupt});
 expect(equipped).toMatchObject({id,skill:'hitman',twin:true,magazine:capacity,clip:loaded,reserve:capacity});
 expect(equipped.separation).toBeGreaterThan(.08);
}

async function report(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,inventory=g.weapons().inventory;
  return {...g.twinFire,ammo:inventory.snapshot(),rounds:inventory.shots-g.twinFire.before,
   obstructed:g.weapons().gunObstructed,now:g.gameTimeMs()};
 }) as Promise<Observation&{ammo:{clip:number;reserve:number;reloading:number};rounds:number;now:number;obstructed:boolean}>;
}

for(const gun of [pistol,uzi])test(`held twin ${gun.name} fire alternate barrels before reloading`,async({page},info)=>{
 test.setTimeout(90000);
 await equip(page,gun,4);
 await page.keyboard.down('ControlLeft');
 await page.waitForFunction(()=> (window as any).__game.weapons().inventory.reloading>0,undefined,{timeout:8000});
 await page.keyboard.up('ControlLeft');
 const empty=await report(page);
 await page.waitForFunction(()=>!(window as any).__game.weapons().inventory.reloading);
 const loaded=await report(page);
 await info.attach('held-fire.json',{body:JSON.stringify({empty,loaded}),contentType:'application/json'});
 const {shots}=empty;
 expect(shots[0].at-empty.down).toBeLessThanOrEqual(67);
 expect(shots.map(s=>s.hand)).toEqual(['right','left','right','left']);
 expect(shots.map(s=>s.clip)).toEqual([3,2,1,0]);
 expect(shots.map(s=>s.reloading)).toEqual([false,false,false,true]);
 expect(shots.every(s=>s.error<.001&&s.reserve===gun.capacity)).toBe(true);
 // DoGunFlash only starts after Fire returns in FIRING, never in RELOADING.
 expect(shots[0].flash).toEqual({right:10000,left:0});
 expect(shots[1].flash.left).toBe(10000);
 expect(shots[1].flash.right).toBeGreaterThan(0);
 expect(shots[1].flash.right).toBeLessThan(10000);
 expect(shots[2].flash.right).toBe(10000);
 expect(shots[2].flash.left).toBeGreaterThan(0);
 expect(shots[3].flash.left).toBeLessThan(shots[2].flash.left);
 for(const side of ['left','right'] as const){
  const alpha=loaded.frames.map(f=>f.alpha[side]);
  expect(alpha).toEqual(loaded.frames.map(f=>Math.min(255,Math.trunc(f.blend[side]*350/10000))));
  expect(alpha.some(a=>a>0&&a<255)).toBe(true);
  expect(alpha.at(-1)).toBe(0);
 }
 // Allow the game frame that crosses the marker and the next loop's reset.
 for(const [right,left] of [[shots[0],shots[1]],[shots[2],shots[3]]]){
  expect(left.at-right.at).toBeGreaterThanOrEqual(gun.delay-34);
  expect(left.at-right.at).toBeLessThanOrEqual(gun.delay+34);
 }
 expect(shots[2].at-shots[0].at).toBeGreaterThanOrEqual(gun.period-1);
 expect(shots[2].at-shots[0].at).toBeLessThanOrEqual(gun.period+35);
 expect(empty.sounds).toEqual(shots.map(s=>s.at));
 expect(loaded.rounds).toBe(4);
 expect(loaded.ammo).toMatchObject({clip:gun.capacity,reserve:0,reloading:0});
 expect(loaded.now-shots[3].at).toBeGreaterThanOrEqual(1999);
 await page.mouse.up({button:'right'});
});

test('one loaded pistol round starts the reload before the left marker',async({page},info)=>{
 test.setTimeout(90000);
 await equip(page,pistol,1);
 await page.keyboard.press('ControlLeft');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.twinFire.up>=0&&g.gameTimeMs()-g.twinFire.up>=500;
 });
 const result=await report(page);
 await info.attach('single-round.json',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.shots.map(s=>s.hand)).toEqual(['right']);
 expect(result.shots[0].reloading).toBe(true);
 expect(result.shots[0].flash).toEqual({right:0,left:0});
 expect(result.frames.every(f=>!f.alpha.left&&!f.alpha.right)).toBe(true);
 expect(result.sounds).toEqual([result.shots[0].at]);
 expect(result.ammo).toMatchObject({clip:0,reserve:pistol.capacity});
 expect(result.ammo.reloading).toBeGreaterThan(0);
 expect(result.rounds).toBe(1);
 await page.mouse.up({button:'right'});
});

async function pistolTap(page:Page){
 await page.keyboard.press('ControlLeft');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.twinFire.up>=0&&g.gameTimeMs()-g.twinFire.up>=700;
 });
 return report(page);
}

for(const interrupt of [false,true])test(interrupt?'an immediate task clear cancels only the pending left shot':
 'an aimed pistol tap finishes the left shot after release without another pair',async({page},info)=>{
 test.setTimeout(90000);
 await equip(page,pistol,4,interrupt);
 const result=await pistolTap(page);
 await info.attach('tap-fire.json',{body:JSON.stringify(result),contentType:'application/json'});
 if(interrupt){
  expect(result.cleared).toBeGreaterThanOrEqual(result.shots[0].at);
  expect(result.cleared-result.shots[0].at).toBeLessThan(pistol.delay-34);
  expect(result.shots.map(s=>s.hand)).toEqual(['right']);
 }else{
  expect(result.shots.map(s=>s.hand)).toEqual(['right','left']);
  expect(result.shots[1].at).toBeGreaterThan(result.up);
  expect(result.shots[1].at-result.shots[0].at).toBeGreaterThanOrEqual(pistol.delay-34);
  expect(result.shots[1].at-result.shots[0].at).toBeLessThanOrEqual(pistol.delay+34);
 }
 expect(result.sounds).toEqual(result.shots.map(s=>s.at));
 expect(result.ammo).toMatchObject({clip:interrupt?3:2,reserve:pistol.capacity,reloading:0});
 expect(result.rounds).toBe(interrupt?1:2);
 await page.mouse.up({button:'right'});
});

for(const low of [false,true])test(low?'a low obstacle blocks both crouched pistols until it clears':
 'left gun contact suppresses only the obstructed pistol until the obstacle clears',async({page},info)=>{
 test.setTimeout(90000);
 await equip(page,pistol,4);
 if(low){
  await page.keyboard.press('KeyC');
  await page.waitForFunction(()=>(window as any).__game.sim.player.crouched);
  const crouchedAt=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
  await page.waitForFunction(t=>(window as any).__game.gameTimeMs()-t>=450,crouchedAt);
 }
 // MODE_AIMWEAPON uses camera heading. Place the collider at piece 8
 // while ducked (0x614efc) or just the left pistol's piece 5 (0x615378).
 const obstacle=await page.evaluate(low=>{
  const g=(window as any).__game,p=g.sim.player.position,heading=g.render().yaw+Math.PI;
  const sin=Math.sin(heading),cos=Math.cos(heading),left=low?0:.18;
  const box=g.RAPIER.ColliderDesc.cuboid(.05,.05,.05)
   .setTranslation(p.x+.5*sin+left*cos,p.y+(low?1.45:1.75),p.z+.5*cos-left*sin);
  return {handle:g.sim.world.createCollider(box).handle as number,at:g.gameTimeMs() as number};
 },low);
 await page.waitForFunction(({at,low})=>{
  const g=(window as any).__game;
  return g.gameTimeMs()-at>=50&&g.weapons().leftGunBlocked()===!low;
 },{...obstacle,low},{timeout:5000});
 const blocked=await pistolTap(page);
 expect(await page.evaluate(()=>(window as any).__game.sim.player.crouched)).toBe(low);
 await page.evaluate(handle=>{
  const world=(window as any).__game.sim.world;
  world.removeCollider(world.getCollider(handle),true);
 },obstacle.handle);
 await page.waitForFunction(at=>{
  const g=(window as any).__game;
  return g.gameTimeMs()-at>=50&&!g.weapons().leftGunBlocked();
 },blocked.now,{timeout:5000});
 const clear=await pistolTap(page);
 await page.mouse.up({button:'right'});
 await info.attach(low?'low-contact.json':'left-contact.json',{body:JSON.stringify({blocked,clear}),contentType:'application/json'});
 expect(blocked.obstructed).toBe(low);
 expect(clear.obstructed).toBe(false);
 expect(blocked.up).toBeGreaterThanOrEqual(0);
 expect(blocked.shots.map(s=>s.hand)).toEqual(low?[]:['right']);
 expect(blocked.ammo.clip).toBe(low?4:3);
 expect(blocked.rounds).toBe(low?0:1);
 expect(blocked.frames.every(f=>!f.alpha.left&&(!low||!f.alpha.right))).toBe(true);
 expect(clear.shots.map(s=>s.hand)).toEqual(low?['right','left']:['right','right','left']);
 expect(clear.ammo.clip).toBe(low?2:1);
 expect(clear.rounds).toBe(low?2:3);
 expect(clear.shots.at(-2)!.at).toBeGreaterThanOrEqual(clear.down);
 expect(clear.frames.some(f=>f.alpha.left>0)).toBe(true);
 expect(clear.sounds).toEqual(clear.shots.map(s=>s.at));
});
