import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

for(const mode of ['soft stay','unrestricted'] as const){
test(`a scripted gunman takes a Sunset building cover point before resuming fire — ${mode}`,async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,w=r.world;
  r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  w.setPedProofs(1,{bullet:true,fire:false,explosion:false,collision:false,melee:false});
  w.setPedCoordinates(1,586.85,-1313.44,13.5);
  w.givePedWeapon(1,22,25);w.setPedCurrentWeapon(1,22);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return Math.abs(g.sim.player.position.x-586.85)<1&&g.sim.player.grounded&&!g.state().terrainHold&&g.weapons().inventory.selected===22;
 },undefined,{timeout:30000});
 const site=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const player=g.sim.player.position,spawn={x:577.05,y:-1318.39,z:12.51};
  // sunset07_law2.dff, law2_stream2.ipl #171. Both the approach and the sight line are unobstructed.
  const marker=g.terrainForProfiling().coverPointsNear(spawn.x,spawn.y,spawn.z,15)
   .find((p:any)=>p.type===2&&p.dir===5&&Math.abs(p.x-577.04)<.01);
  if(!marker)throw Error('Missing Sunset cover marker');
  const origin={x:marker.x,y:marker.z+1,z:-marker.y};
  const sight=g.rayBetween(origin,{x:player.x,y:player.y+1,z:player.z});
  const path=g.rayBetween(origin,{x:spawn.x,y:spawn.z+1,z:-spawn.y});
  return {guard:m.peds.create(25,287,spawn),marker,player,sight,path};
 });
 await info.attach('site.json',{body:JSON.stringify(site),contentType:'application/json'});
 const {marker,guard}=site;
 expect(marker).toMatchObject({x:expect.closeTo(577.0427,3),y:expect.closeTo(-1315.3889,3),z:expect.closeTo(12.50647,3)});
 expect(site).toMatchObject({sight:null,path:null});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,0);w.givePedWeapon(h,31,300);w.setPedAccuracy(h,100);
 },guard);
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p.weapon?.info.type===31&&p.actor.player.grounded&&p.actor.player.position.y<12.65;
 },guard);
 await page.waitForFunction(key=>(window as any).__game.pedestrians().guardCover.points.some((pt:any)=>pt.key===key),marker.key,{timeout:8000});
 const command=(name:string,...args:number[])=>{
  const op=scmOpcode(name);
  return [op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
 };
 const stay=mode==='soft stay'?command('SET_CHAR_KINDA_STAY_IN_SAME_PLACE',guard,1):[];
 const script=[...stay,...command('TASK_KILL_CHAR_ON_FOOT',guard,1),78,0];
 const rows=await page.evaluate(async({guard,marker,script})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),p=m.peds.entity(guard);
  const step=m.step,prior=crowd.armedMoveRandom,start=g.gameTimeMs();
  const sample=()=>{
   const q=p.actor.player.position,cj=g.sim.player.position,held=p.order?.postAttack?.cover,v=p.view.snapshot();
   return {time:g.gameTimeMs()-start,key:held?.key,travel:!!held?.travel,duck:w.pedIsDucking(guard),action:v.action,
    x:q.x,y:-q.z,z:q.y+1,gap:Math.hypot(q.x-marker.x,q.z+marker.y),ammo:w.pedWeaponAmmo(guard,31),
    facing:Math.cos(p.actor.player.heading-Math.atan2(cj.x-q.x,cj.z-q.z)),
    strafe:v.gun?.poses.some((s:any)=>(s.clip==='left'||s.clip==='right')&&s.playing&&s.blend>.5)??false,
    soft:!!p.flags?.kindaStayInSamePlace,hard:!!p.flags?.stayInSamePlace,
    shooting:w.pedIsShooting(guard),order:p.order?.kind,clip:v.reaction};
  };
  const rows:ReturnType<typeof sample>[]=[];
  try{
   crowd.armedMoveRandom=()=>1/65536;
   m.step=function(...args:unknown[]){rows.push(sample());return step.apply(this,args);};
   const {thread}=m.runtime.start(0,[],{space:new Uint8Array(script)});
   thread.usesMissionCleanup=false;thread.run(start,20,1);
   while(g.gameTimeMs()<start+6500&&!rows.some(s=>s.shooting))await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  }finally{crowd.armedMoveRandom=prior;m.step=step;}
  return rows;
 },{guard,marker,script});
 await info.attach('building-cover.json',{body:JSON.stringify(rows),contentType:'application/json'});
 const approach=rows.filter(s=>s.travel);
 expect(approach.length).toBeGreaterThan(10);
 expect(approach.every(s=>s.soft===(mode==='soft stay')&&!s.hard&&s.key===marker.key&&s.ammo===300&&!s.shooting)).toBe(true);
 expect(approach[0].gap).toBeGreaterThan(2);
 expect(approach.some(s=>s.duck&&s.action==='crouchWalk')).toBe(true);
 const shot=rows.find(s=>s.ammo<300);
 expect(shot).toMatchObject({key:marker.key,travel:false,order:'killPed',shooting:true,
  action:'crouchIdle',duck:true,clip:'police_crouch_fire',strafe:false});
 expect(shot!.facing).toBeGreaterThan(.9);
 expect(shot!.gap).toBeLessThan(.75);
 expect(errors).toEqual([]);
});
}
