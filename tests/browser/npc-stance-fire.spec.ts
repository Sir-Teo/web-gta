import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

// A local variable holds the recorded sequence handle.
function command(name:string,...args:(number|'sequence')[]){
 const op=scmOpcode(name);
 return [op&255,op>>8,...args.flatMap(v=>v==='sequence'?[3,0,0]:[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
}

test('a scripted TEC9 burst resumes at the crouched marker after TASK_TOGGLE_DUCK',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const hangar={x:-1409.154,y:506.464,z:10.195};
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:true,fire:true,collision:false,melee:false});
  w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x+12,y,z);
 },hangar);
 await page.waitForFunction(x=>{
  const g=(window as any).__game;
  return Math.abs(g.sim.player.position.x-x)<.2&&g.sim.player.grounded&&!g.state().terrainHold;
 },hangar.x+12);
 const h=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,hangar);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,h);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270);w.setPedShootRate(h,100);w.setPedWeaponSkill(h,1);w.givePedWeapon(h,32,100);
 },h);
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p.actor.player.grounded&&p.weapon?.info.type===32;
 },h);
 // At 385 ms the TEC9 is past the crouched loop end (354 ms), but
 // still short of the standing fire marker (410 ms). No idle step
 // separates the two GunControl tasks.
 const code=[
  ...command('OPEN_SEQUENCE_TASK','sequence'),
  ...command('TASK_SHOOT_AT_CHAR',-1,1,385),
  ...command('TASK_TOGGLE_DUCK',-1,1),
  ...command('TASK_SHOOT_AT_CHAR',-1,1,1300),
  ...command('CLOSE_SEQUENCE_TASK','sequence'),
  ...command('PERFORM_SEQUENCE_TASK',h,'sequence'),
  ...command('CLEAR_SEQUENCE_TASK','sequence'),78,0,
 ];
 const result=await page.evaluate(async({h,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(h);
  const start=g.gameTimeMs(),step=m.step,{loop2}=p.weapon.info;
  const read=()=>({at:g.gameTimeMs()-start,order:p.order?.kind,crouched:p.actor.player.crouched,clip:p.view.reactionName,
   active:p.gunState.active,time:p.gunState.time,rounds:p.gunState.rounds,ammo:w.pedWeaponAmmo(h,32),shot:w.pedIsShooting(h)});
  const rows:ReturnType<typeof read>[]=[];
  m.step=function(...args:unknown[]){rows.push(read());return step.apply(this,args);};
  try{
   const {thread}=m.runtime.start(0,[],{space:new Uint8Array(code)});
   thread.usesMissionCleanup=false;thread.run(start,20,1);
   while(g.gameTimeMs()-start<1850)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  }finally{m.step=step;}
  return {rows,loop2};
 },{h,code});
 await info.attach('stance-fire.json',{body:JSON.stringify(result),contentType:'application/json'});
 const {rows,loop2}=result;
 const standing=rows.filter(r=>r.active&&!r.crouched);
 expect(standing.at(-1)?.time).toBeGreaterThan(loop2.end);
 expect(standing.every(r=>r.ammo===100&&!r.shot)).toBe(true);
 const duck=rows.filter(r=>r.order==='gunAt'&&r.crouched);
 expect(duck[0]).toMatchObject({active:true,clip:'police_crouch_fire',rounds:50,ammo:100});
 expect(duck[0].time).toBeLessThan(.04);
 const first=duck.find(r=>r.shot);
 expect(first).toMatchObject({ammo:99,rounds:49});
 expect(first!.time).toBeGreaterThan(loop2.fire+.01);
 expect(first!.time).toBeLessThan(loop2.fire+.05);
 expect(duck.at(-1)?.ammo).toBeLessThan(98);
 expect(rows.at(-1)).toMatchObject({order:'standStill',shot:false});
 expect(errors).toEqual([]);
});
