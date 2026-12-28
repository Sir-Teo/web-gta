import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {readImgEntry,readImgIndex} from '../../src/assets/img';
import {decodeScmInstruction,readScmHeader} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

async function stage(page:Page){
 test.setTimeout(150000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 const object=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.state().player.position;
  return g.missionForProfiling().runtime.game.objects.create('cardboardbox',
   {x:p.x+3,y:-p.z,z:p.y+1},{external:false,missionCleanup:false}).handle as number;
 });
 await page.waitForFunction(h=>!!(window as any).__game.scriptObjectViews()?.bodyOf(h),object);
 return object;
}

/** Replay only the relevant instructions, retaining their encoded global references and order. */
function commands(script:Uint8Array,...offsets:number[]){
 return offsets.flatMap(at=>Array.from(script.subarray(at,decodeScmInstruction(script,at).end)));
}

test('basketball cleanup restores the prior weapon choice before detaching from the dunk object without losing ammo',async({page})=>{
 const file=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const script=await readImgEntry(file,(await readImgIndex(file)).find(e=>e.name.toLowerCase()==='basketb.scm')!);
 const object=await stage(page);
 const result=await page.evaluate(({object,enter,exit})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,inv=g.weapons().inventory;
  const run=(bytes:number[])=>r.startStreamed(Uint8Array.of(...bytes,0x4e,0)).thread.run(g.gameTimeMs(),20,0);
  inv.give(28,233);inv.select(28);
  const ammo=()=>r.world.pedWeaponAmmo(1,28);
  const before=ammo();
  r.globals.setInt32(35128,object,true);
  run(enter);
  const dunk={collision:g.sim.playerCollider.isEnabled(),selected:inv.selected,saved:r.globals.getInt32(35152,true)};
  // l22=1 in the interrupted dunk. The normal completed dunk has already detached.
  run(exit);
  return {before,dunk,after:ammo(),selected:inv.selected,collision:g.sim.playerCollider.isEnabled()};
 },{object,enter:commands(script,3865,3951,10407),exit:commands(script,5179,5422)});
 expect(result.before).toBeGreaterThanOrEqual(233);
 expect(result.dunk).toEqual({collision:false,selected:0,saved:28});
 expect(result.after).toBe(result.before);
 expect(result.selected).toBe(0);expect(result.collision).toBe(true);
});

test('SHRANGE empties each old mounted weapon and preserves the next grant through the same-tick handoff',async({page})=>{
 const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {start,end}=readScmHeader(main).missions[113],script=main.subarray(start,end);
 const object=await stage(page);
 const result=await page.evaluate(({object,enter,rounds,exit})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,inv=g.weapons().inventory;
  const run=(bytes:number[])=>r.start(0,[],{space:Uint8Array.of(...bytes,0x4e,0)}).thread.run(g.gameTimeMs(),20,0);
  const ammo=(id:number)=>r.world.pedWeaponAmmo(1,id);
  inv.give(34,17);inv.select(34);
  const before=ammo(34);
  r.globals.setInt32(32260,object,true);
  run(enter);
  const mounted={weapon:inv.selected,ammo:ammo(22),collision:g.sim.playerCollider.isEnabled()};
  const steps=rounds.map(bytes=>{
   const old=inv.selected;run(bytes);
   return {weapon:inv.selected,oldAmmo:ammo(old),ammo:ammo(inv.selected),collision:g.sim.playerCollider.isEnabled()};
  });
  run(exit);
  return {before,mounted,steps,selected:inv.selected,after:ammo(34),lastAmmo:ammo(30),collision:g.sim.playerCollider.isEnabled()};
 },{object,enter:commands(script,4576),rounds:[4706,4773,4840].map(at=>commands(script,at,at+12,at+17)),exit:commands(script,10460)});
 expect(result.mounted).toMatchObject({weapon:22,collision:false});
 expect(result.mounted.ammo).toBeGreaterThanOrEqual(30000);
 expect(result.steps).toEqual([28,25,30].map(weapon=>({weapon,oldAmmo:0,ammo:99999,collision:false})));
 expect(result.before).toBeGreaterThanOrEqual(17);
 expect(result.after).toBe(result.before);
 expect(result).toMatchObject({selected:34,lastAmmo:0,collision:true});
});
