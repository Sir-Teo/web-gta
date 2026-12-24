import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('detached dynamite coasts with collision off and falls again when it is enabled',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.missionForProfiling().runtime.world.pedPosition(1);
  return g.missionForProfiling().runtime.game.objects.create('dynamite',{x:p.x+3,y:p.y,z:p.z+9},{external:false,missionCleanup:false}).handle;
 });
 await page.waitForFunction(h=>(window as any).__game.scriptObjectViews().bodyOf(h)?.numColliders()>0,handle);
 const start=await page.evaluate(h=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects;
  const p=objects.at(h).position,box=objects.create('dyno_box_b',{...p},{external:false,missionCleanup:false});
  const zero={x:0,y:0,z:0};
  objects.setVelocity(box.handle,{x:2,y:0,z:0});
  objects.attach(h,'object',box.handle,zero,zero);
  objects.setUsesCollision(h,false);
  r.world.detachObject(h,0,0,0,false);
  return {...p,at:g.gameTimeMs()};
 },handle);
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,o=g.missionForProfiling().runtime.game.objects.at(h);
  return {...o.position,velocity:o.velocity,at:g.gameTimeMs()};
 },handle);
 await expect.poll(async()=>(await read()).at).toBeGreaterThan(start.at+600);
 const moved=await read();
 expect(moved.x).toBeGreaterThan(start.x+.4);
 expect(moved.z).toBeCloseTo(start.z,3);
 expect(moved.velocity.z).toBe(0);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.game.objects.setUsesCollision(h,true),handle);
 await expect.poll(async()=>(await read()).z).toBeLessThan(start.z-1);
 expect(errors).toEqual([]);
});

/** A script object is a CPhysical the world collides with: its model's COL stands where the record puts it, moves
 * with the record, goes when the script turns its collision off, and a blast ObjectDamages it (a cardboard box,
 * OBJECT.DAT effect 20, smashes: hidden, collision off, HAS_OBJECT_BEEN_DAMAGED). */
test('a script object collides, follows its record and smashes in a blast',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.state().player.position,x=p.x+8,z=p.z,ground=g.groundAt(x,z,p.y+20)??p.y;
  const objects=g.missionForProfiling().runtime.game.objects,object=objects.create('cardboardbox',{x,y:-z,z:ground+.3},{external:false,missionCleanup:false});
  return {handle:object.handle,x,z,top:ground+20,effect:object.colDamageEffect,multiplier:object.colDamageMultiplier};
 });
 expect([made.effect,made.multiplier]).toEqual([20,2.5]);
 await expect.poll(()=>page.evaluate(m=>(window as any).__game.rayDown(m.x,m.z,m.top)?.scriptObject??null,made),{timeout:60000}).toBe(made.handle);
 // MAKE_OBJECT_TARGETTABLE opts a physical object into touch aim while it can be hit.
 const aimX=()=>page.evaluate(m=>{
  const g=(window as any).__game,body=g.scriptObjectViews().bodyOf(m.handle);
  if(!body?.numColliders())return null;
  const collider=body.collider(0).handle;
  return g.weapons().automaticAimTargets().find((t:{handle:number})=>t.handle===collider)?.position.x??null;
 },made);
 expect(await aimX()).toBeNull();
 await page.evaluate(m=>{(window as any).__game.missionForProfiling().runtime.game.objects.at(m.handle).targetable=true;},made);
 const before=await aimX();
 expect(before).toBeCloseTo(made.x,0);
 // The record moves; the body follows it.
 await page.evaluate(m=>{const o=(window as any).__game.missionForProfiling().runtime.game.objects.at(m.handle);o.position={...o.position,x:o.position.x+3};},made);
 await expect.poll(()=>page.evaluate(m=>(window as any).__game.rayDown(m.x+3,m.z,m.top)?.scriptObject??null,made),{timeout:10000}).toBe(made.handle);
 expect(await page.evaluate(m=>(window as any).__game.rayDown(m.x,m.z,m.top)?.scriptObject??null,made)).toBeNull();
 expect(await aimX()).toBeCloseTo(before+3,3);
 // SET_OBJECT_COLLISION off takes it out of the world's way, and back on puts it back.
 await page.evaluate(m=>{(window as any).__game.missionForProfiling().runtime.game.objects.setUsesCollision(m.handle,false);},made);
 await expect.poll(()=>page.evaluate(m=>(window as any).__game.rayDown(m.x+3,m.z,m.top)?.scriptObject??null,made),{timeout:10000}).toBeNull();
 expect(await aimX()).toBeNull();
 await page.evaluate(m=>{(window as any).__game.missionForProfiling().runtime.game.objects.setUsesCollision(m.handle,true);},made);
 await expect.poll(()=>page.evaluate(m=>(window as any).__game.rayDown(m.x+3,m.z,m.top)?.scriptObject??null,made),{timeout:10000}).toBe(made.handle);
 expect(await aimX()).toBeCloseTo(before+3,3);
 // ADD_EXPLOSION beside it.
 await page.evaluate(m=>{const w=(window as any).__game.missionForProfiling().runtime.world,o=(window as any).__game.missionForProfiling().runtime.game.objects.at(m.handle);w.addExplosion(o.position.x+1,o.position.y,o.position.z,0);},made);
 await expect.poll(()=>page.evaluate(m=>(window as any).__game.missionForProfiling().runtime.game.objects.hasBeenDamaged(m.handle),made),{timeout:10000}).toBe(true);
 const after=await page.evaluate(m=>{const o=(window as any).__game.missionForProfiling().runtime.game.objects.at(m.handle);return {visible:o.visible,collision:o.usesCollision,weapon:o.lastWeaponDamage};},made);
 expect(after).toEqual({visible:false,collision:false,weapon:51});
 await expect.poll(()=>page.evaluate(m=>(window as any).__game.rayDown(m.x+3,m.z,m.top)?.scriptObject??null,made),{timeout:10000}).toBeNull();
 expect(await aimX()).toBeNull();
 expect(errors).toEqual([]);
});
