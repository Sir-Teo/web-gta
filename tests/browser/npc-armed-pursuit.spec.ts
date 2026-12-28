import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const hangar={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};

async function prepare(page:Page,player:typeof hangar){
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
  w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x,y,z);
 },player);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,cj=g.sim.player;
  return Math.hypot(cj.position.x-x,cj.position.z+y)<.2&&cj.grounded&&!g.state().terrainHold;
 },player);
 const guard=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(25,287,point) as number,hangar);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270);w.givePedWeapon(h,31,300);w.setPedAccuracy(h,100);w.setPedShootRate(h,100);
 },guard);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return g.gameTimeMs()>5500&&p.weapon?.info.type===31&&p.actor.player.grounded;
 },guard);
 const opcode=scmOpcode('TASK_KILL_CHAR_ON_FOOT');
 const script=[opcode&255,opcode>>8,...[guard,1].flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255]),78,0];
 return {guard,hangar,script,errors};
}

test('an unrestricted M4 guard closes to half range, fires, then pursues a retreating target',async({page},info)=>{
 const {guard,script,errors}=await prepare(page,{...hangar,x:hangar.x+31});
 const rows=await page.evaluate(async({guard,hangar,script})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
  const crowd=g.pedestrians(),prior=crowd.armedMoveRandom,step=m.step,begin=g.gameTimeMs();
  const sample=()=>{
   const q=p.actor.player.position,b=g.sim.player.position,attack=p.order?.postAttack;
   const d=Math.hypot(b.x-q.x,b.z-q.z);
   const hit=g.rayBetween({x:q.x+.7*(b.x-q.x)/d,y:q.y+1.5,z:q.z+.7*(b.z-q.z)/d},{x:b.x,y:b.y+1.5,z:b.z});
   return {time:g.gameTimeMs()-begin,advance:q.x-hangar.x,retreated:b.x>hangar.x+36,blocked:hit?hit.model??'body':null,
    distance:Math.hypot(d,b.y-q.y),range:p.weapon.info.targetRange,order:p.order?.kind,
    restricted:!!(p.flags?.kindaStayInSamePlace||p.flags?.stayInSamePlace||p.frozen),action:p.view.snapshot().action,
    seek:attack?.seek?.radius,seekStart:attack?.seek?.startedMs,started:attack?.startedMs,
    firing:p.gunFight?.shooting,shot:w.pedIsShooting(guard),ammo:w.pedWeaponAmmo(guard,31)};
  };
  const rows:ReturnType<typeof sample>[]=[];
  const until=async(done:()=>boolean)=>{
   while(g.gameTimeMs()<begin+11500&&!done())await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  };
  try{
   crowd.armedMoveRandom=()=>.9;
   m.step=function(...args:unknown[]){rows.push(sample());return step.apply(this,args);};
   const slot=r.start(0,[],{space:new Uint8Array(script)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(begin,20,1);
   await until(()=>rows.some(s=>s.shot));
   // Move CJ back into the outer half of the M4 range while GunControl is active.
   w.setPedCoordinates(1,hangar.x+41,hangar.y,hangar.z);
   await until(()=>rows.some(s=>s.retreated&&s.distance<s.range/2&&s.shot));
  }finally{m.step=step;crowd.armedMoveRandom=prior;}
  return rows;
 },{guard,hangar,script});
 await info.attach('pursuit.json',{body:JSON.stringify(rows),contentType:'application/json'});
 expect(rows.every(s=>s.order==='killPed'&&!s.restricted&&s.blocked===null&&s.range===45&&s.distance<s.range)).toBe(true);
 // Android 0x61cb68–c8 and 0x61e474–528. A free shooter seeks until strictly inside half range.
 const first=rows.find(s=>s.firing)!;
 expect(first.distance).toBeLessThan(22.5);
 expect(first.distance).toBeGreaterThan(22);
 const approach=rows.filter(s=>s.time<first.time);
 expect(approach.every(s=>s.seek===6&&s.ammo===300&&!s.shot)).toBe(true);
 expect(approach.some(s=>s.action==='run')).toBe(true);
 expect(first.advance).toBeGreaterThan(8);
 expect(rows.some(s=>!s.retreated&&s.shot&&s.ammo<300)).toBe(true);
 // Android 0x61e588–604. Recent fire does not renew the outer-range 2500 ms deadline.
 const outer=rows.filter(s=>s.retreated&&s.distance>23);
 const chase=outer.find(s=>s.seek===20)!;
 expect(outer.some(s=>s.shot&&s.time>first.time+1200)).toBe(true);
 expect(chase).toBeDefined();
 expect(chase.seekStart-first.started).toBeGreaterThan(2500);
 expect(chase.seekStart-first.started).toBeLessThan(3500);
 const running=outer.filter(s=>s.time>=chase.time);
 expect(running.filter(s=>s.action==='run').length).toBeGreaterThan(10);
 // IS_CHAR_SHOOTING spans both physics ticks in the SCM frame. A final
 // round fired on the first tick can still be reported on the transition.
 expect(running.every(s=>s.seek===20&&!s.firing&&s.ammo===chase.ammo)).toBe(true);
 expect(running.slice(1).every(s=>!s.shot)).toBe(true);
 expect(running.at(-1)!.advance-chase.advance).toBeGreaterThan(5);
 const next=rows.find(s=>s.retreated&&s.distance<22.5&&s.shot)!;
 expect(next.advance).toBeGreaterThan(18);
 expect(next.ammo).toBeLessThan(chase.ammo);
 expect(errors).toEqual([]);
});

test('a guard below the flight deck retries a blocked approach, then fires when CJ comes downstairs',async({page},info)=>{
 const {guard,script,errors}=await prepare(page,{...hangar,x:hangar.x+3,z:19.03});
 const rows=await page.evaluate(async({guard,hangar,script})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
  const crowd=g.pedestrians(),prior=crowd.armedMoveRandom,step=m.step,begin=g.gameTimeMs();
  const sample=()=>{
   const a=p.order?.postAttack,q=p.actor.player.position,b=g.sim.player.position;
   return {ms:g.gameTimeMs()-begin,above:b.y>16,dx:q.x-hangar.x,gap:Math.hypot(b.x-q.x,b.z-q.z),phase:a?.seek?.travel?.phase,
    radius:a?.seek?.radius,start:a?.seek?.startedMs,blockedSince:a?.blockedSinceMs,blocked:a?.sight?.blockedMs,
    paused:a?.waitUntilMs!==undefined,aiming:p.gunFight?.shooting,ammo:w.pedWeaponAmmo(guard,31)};
  };
  const rows:ReturnType<typeof sample>[]=[];
  const until=async(done:()=>boolean)=>{
   while(g.gameTimeMs()<begin+10500&&!done())await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  };
  try{
   crowd.armedMoveRandom=()=>.9;
   m.step=function(...args:unknown[]){rows.push(sample());return step.apply(this,args);};
   const slot=r.start(0,[],{space:new Uint8Array(script)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(begin,20,1);
   await until(()=>rows.some(s=>s.phase==='route'));
   w.setPedCoordinates(1,hangar.x+8,hangar.y,hangar.z);
   await until(()=>rows.some(s=>!s.above&&s.ammo<300));
  }finally{m.step=step;crowd.armedMoveRandom=prior;}
  return rows;
 },{guard,hangar,script});
 await info.attach('blocked-pursuit.json',{body:JSON.stringify(rows),contentType:'application/json'});
 const roof=rows.filter(s=>s.above);
 expect(roof.length).toBeGreaterThan(100);
 expect(roof.every(s=>!s.aiming&&s.ammo===300&&s.blocked>0)).toBe(true);
 expect(roof.some(s=>s.phase==='wait'&&s.radius===6)).toBe(true);
 expect(roof.some(s=>s.paused)).toBe(true);
 const retries=roof.filter(s=>s.blockedSince&&s.start);
 expect(retries.every(s=>s.start-s.blockedSince>3000||s.radius===6)).toBe(true);
 expect(retries.some(s=>s.radius>3&&s.radius<5&&Math.abs(s.dx)<.1)).toBe(true);
 // CJ can shift slightly while the elevated spawn settles. Compare the
 // radius with the live horizontal gap on the first tick of each new seek.
 const chase=retries.find(s=>s.phase==='route')!;
 expect(chase.radius).toBeCloseTo(6-(chase.start-chase.blockedSince-3000)/1000,4);
 expect(chase.radius).toBeLessThanOrEqual(chase.gap+.2);
 expect(chase.radius).toBeLessThan(4);
 const below=rows.filter(s=>!s.above);
 expect(below.some(s=>s.blocked===0&&s.aiming&&s.ammo<300&&s.radius===undefined)).toBe(true);
 expect(errors).toEqual([]);
});
