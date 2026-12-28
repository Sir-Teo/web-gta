import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('HEIST9 recognizes a tear gas canister between the vent corners without consuming it',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:70000});
 await endStoryMission(page);
 const checks=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),weapons=g.weapons();
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // PC 2389706 and Android 2441498 both specify the larger X and Z first.
  const code=bytes.slice(2389706,2389738+2);code.set([0x4e,0],code.length-2);
  const check=(x:number,y:number,z:number,weapon=17)=>{
   const item={weapon,position:{x,y:z,z:-y}};
   weapons.projectiles.push(item);
   const slot=m.runtime.start(0,[],{space:code});
   slot.thread.run(g.gameTimeMs(),100,1);
   const retained=weapons.projectiles.pop()===item;
   return {found:slot.thread.condition,retained};
  };
  return [check(2141,1624,1000),check(2145,1624,1000),check(2141,1620,1000),check(2141,1624,997),check(2141,1624,1000,39)];
 });
 expect(checks.map(c=>c.retained)).toEqual([true,true,true,true,true]);
 expect(checks.map(c=>c.found)).toEqual([true,false,false,false,false]);
});

test('the packed teargasAD emitter follows a live canister until HEIST9 clears projectiles',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:70000});
 await endStoryMission(page);
 await page.waitForFunction(()=>!!(window as any).__game.weapons().fx?.effects);
 const probe=await page.evaluateHandle(async()=>{
  const g=(window as any).__game,w=g.weapons(),fx=w.fx,rt=g.missionForProfiling().runtime;
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const p=g.sim.player.position;
  const gas={id:456987,weapon:17,kind:'gas',position:{x:p.x+1,y:p.y+2,z:p.z},velocity:{x:0,y:0,z:0},byPlayer:true,stuck:true,fuse:20};
  w.projectiles.push(gas);
  const inBox=()=>{
   const {x,y,z}=gas.position,at={x,y:-z,z:y};
   return w.projectilesInBox(at,at);
  };
  const clear=(offset:number)=>{
   // Both original CLEAR_AREA instructions have four literal floats and a byte flag.
   const space=bytes.slice(offset,offset+26);space.set([0x4e,0],24);
   rt.start(0,[],{space}).thread.run(g.gameTimeMs(),100,1);
  };
  return {gas,fx,inBox,clear,emitter:()=>fx.manager.systems.find((s:any)=>s.name==='teargasAD')};
 });
 await page.waitForFunction(q=>!!q.emitter(),probe);
 const emitter=await probe.evaluateHandle(q=>q.emitter());
 const launch=await probe.evaluate(q=>{
  const {x,y,z}=q.gas.position;
  q.clear(684741); // CRASH4 clears a small remote area and keeps projectiles.
  q.gas.position.x+=2;
  return {texture:!!q.fx.texture('bullethitsmoke'),at:Array.from(q.emitter().composite().slice(9)),expected:[x,-z,y],present:q.inBox()};
 });
 expect(launch.texture).toBe(true);
 expect(launch.present).toBe(true);
 expect(launch.at).toEqual(launch.expected);
 await page.waitForFunction(q=>q.fx.manager.prims.some((p:any)=>p.particles.some((v:any)=>v.system===q.emitter())),probe);
 const moved=await emitter.evaluate(s=>Array.from(s.composite().slice(9)));
 expect(moved).toEqual([launch.expected[0]+2,...launch.expected.slice(1)]);
 // HEIST9 clears projectiles globally even though its radius-30 area is far from Grove Street.
 expect(await probe.evaluate(q=>{q.clear(2389876);return q.inBox();})).toBe(false);
 await page.waitForFunction(s=>s.destroyed,emitter);
 expect(await probe.evaluate(q=>q.emitter()===undefined)).toBe(true);
});
