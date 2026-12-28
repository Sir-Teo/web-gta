import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const hangar={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};

test('an M4 guard with clear sight backs away from a container to free his rifle before firing',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
  w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x+10,y,z);
 },hangar);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,cj=g.sim.player;
  return Math.hypot(cj.position.x-x-10,cj.position.z+y)<.2&&cj.grounded&&!g.state().terrainHold;
 },hangar);
 const guard=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,hangar);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270);w.givePedWeapon(h,31,300);
 },guard);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return g.gameTimeMs()>=5500&&p.weapon?.info.type===31&&p.actor.player.grounded;
 },guard);
 const container=await page.evaluate(guard=>{
  const m=(window as any).__game.missionForProfiling(),o=m.runtime.game.objects,p=m.peds.entity(guard).actor.player.position;
  // The near corner of the container's COL box lands 0.385 m ahead and
  // 0.24 m right. Both rifle probes reach it, the head ray passes beside it.
  const obj=o.create('KMB_CONTAINER_RED',{x:p.x+1.94,y:-p.z-3.83,z:p.y+1.45},{external:false,missionCleanup:false});
  o.freezePosition(obj.handle,true);
  return obj.handle as number;
 },guard);
 await page.waitForFunction(h=>{
  const b=(window as any).__game.scriptObjectViews()?.bodyOf(h);
  return b&&b.numColliders()&&b.collider(0).translation().x< -1400;
 },container);
 const command=(name:string,...args:number[])=>{
  const op=scmOpcode(name);
  return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
 };
 const script=[...command('SET_CHAR_STAY_IN_SAME_PLACE',guard,1),...command('TASK_KILL_CHAR_ON_FOOT',guard,1),78,0];
 const release=[...command('SET_CHAR_STAY_IN_SAME_PLACE',guard,0),78,0];
 const result=await page.evaluate(async({guard,container,script,release})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
  const b=g.scriptObjectViews().bodyOf(container);
  const read=()=>{
   const {position:pos,heading}=p.actor.player,sin=Math.sin(heading),cos=Math.cos(heading);
   const distances=[.35,.50].map(forward=>{
    const q={x:pos.x+sin*forward-cos*.18,y:pos.y+1.75,z:pos.z+cos*forward+sin*.18};
    return Math.min(...Array.from({length:b.numColliders()},(_,i)=>{
     const hit=b.collider(i).projectPoint(q,true).point;
     return Math.hypot(q.x-hit.x,q.y-hit.y,q.z-hit.z);
    }));
   });
   return {distances,x:pos.x,stay:!!p.flags.stayInSamePlace,heading:w.pedHeading(guard),ammo:w.pedWeaponAmmo(guard,31),at:g.gameTimeMs(),
    clear:p.order?.postAttack?.sight?.clearMs,order:p.order?.kind,crouched:p.actor.player.crouched};
  };
  const issue=(code:number[])=>{
   const slot=r.start(0,[],{space:new Uint8Array(code)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(g.gameTimeMs(),20,1);
  };
  const start=g.gameTimeMs();
  issue(script);
  while(g.gameTimeMs()<start+1900)await new Promise(requestAnimationFrame);
  const blocked=read();
  // Leave the obstacle intact. The same armed task now has space to retreat.
  issue(release);
  let backed;
  while(g.gameTimeMs()<start+6000&&w.pedWeaponAmmo(guard,31)===blocked.ammo){
   await new Promise(requestAnimationFrame);
   const state=read();
   if(!backed&&state.ammo===300&&state.distances.every(d=>d>.13))backed=state;
  }
  return {blocked,backed,shot:read()};
 },{guard,container,script,release});
 await info.attach('armed-obstruction.json',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.blocked.distances.every(d=>d<.13)).toBe(true);
 expect(result.blocked.clear).toBeGreaterThan(0);
 expect(result.blocked).toMatchObject({order:'killPed',crouched:false,ammo:300,stay:true});
 expect(result.backed).toMatchObject({order:'killPed',ammo:300,stay:false});
 expect(result.backed!.x).toBeLessThan(result.blocked.x-.2);
 expect(result.shot.distances.every(d=>d>.13)).toBe(true);
 expect(result.shot.ammo).toBeLessThan(300);
 expect(errors).toEqual([]);
});
