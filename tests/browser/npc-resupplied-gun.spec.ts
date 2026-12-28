import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('ADD_AMMO_TO_CHAR lets an empty pistol fire at the first marker without a reload',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // A clear lane through the carrier hangar. Keep CJ to the side.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1395,501,10.203));
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return Math.abs(g.sim.player.position.x+1395)<1&&g.sim.player.grounded&&!g.state().terrainHold;
 });
 const guard=await page.evaluate(()=>(window as any).__game.missionForProfiling().peds.create(
  25,287,{x:-1409.154,y:506.464,z:10.195}) as number);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270);
  w.givePedWeapon(h,22,17);
 },guard);
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p.weapon?.info.type===22&&p.actor.player.grounded;
 },guard);
 function command(name:string,...args:(number|number[])[]){
  const op=scmOpcode(name);
  return [op&255,op>>8,...args.flatMap(v=>Array.isArray(v)?v:[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
 }
 const float=(n:number)=>[6,...new Uint8Array(new Float32Array([n]).buffer)];
 const zero=command('SET_CHAR_AMMO',guard,22,0);
 const fire=[...command('ADD_AMMO_TO_CHAR',guard,22,5),
  ...command('TASK_SHOOT_AT_COORD',guard,float(-1395),float(506.464),float(11.2),500)];
 const result=await page.evaluate(async({guard,zero,fire})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(guard);
  const start=g.gameTimeMs(),step=m.step,crowd=g.pedestrians(),onShot=crowd.onShot;
  const run=(code:number[])=>{
   const {thread}=m.runtime.start(0,[],{space:new Uint8Array([...code,78,0])});
   thread.usesMissionCleanup=false;thread.run(start,20,1);
  };
  const read=()=>({at:g.gameTimeMs()-start,order:p.order?.kind,active:w.pedActiveWeapon(guard).type,
   ammo:w.pedWeaponAmmo(guard,22),clip:p.gunState.rounds,reload:p.gunState.reload,flash:p.flash,
   shooting:w.pedIsShooting(guard),animation:p.view.reactionName});
  const loaded=read();
  run(zero);
  const empty=read();
  run(fire);
  const rows=[read()],shots:ReturnType<typeof read>[]=[];
  crowd.onShot=function(...args:any[]){
   if(args[2]===22&&args[4]?.id==='ped:'+p.id)shots.push(read());
   return onShot?.apply(this,args);
  };
  m.step=function(...args:unknown[]){rows.push(read());return step.apply(this,args);};
  try{
   while(g.gameTimeMs()-start<650)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  }finally{m.step=step;crowd.onShot=onShot;}
  return {loaded,empty,rows,shots};
 },{guard,zero,fire});
 await info.attach('resupplied-pistol.json',{body:JSON.stringify(result),contentType:'application/json'});
 const {loaded,empty,rows,shots}=result;
 expect(loaded).toMatchObject({active:22,ammo:17,clip:17,reload:0});
 expect(empty).toMatchObject({active:22,ammo:0,clip:0,reload:0});
 expect(rows[0]).toMatchObject({active:22,ammo:5,clip:0,reload:0});
 expect(rows.every(row=>row.reload===0)).toBe(true);
 const shot=shots[0];
 expect(shot).toMatchObject({order:'gunAt',active:22,ammo:4,clip:4,reload:0,flash:10000,shooting:true});
 // Right pistol fires on the first step crossing frame 6 + .01 s.
 expect(shot.at).toBeGreaterThanOrEqual(210);
 expect(shot.at).toBeLessThanOrEqual(244);
 expect(rows.find(row=>row.shooting)).toMatchObject({clip:4,ammo:4});
 expect(rows.filter(row=>row.at<shot.at).every(row=>row.clip===0&&row.ammo===5)).toBe(true);
});
