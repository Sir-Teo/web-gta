import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const command=(at:number)=>Array.from(main.subarray(at,decodeScmInstruction(main,at).end));

for(const scenario of ['SHRANGE same slot','SHRANGE other slot','HEIST5'])test(`${scenario} detach restores the live weapon in the saved slot and writes only its total`,async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.weapons()?.inventory.slotOf(24)===2);
 await endStoryMission(page);
 const heist=scenario==='HEIST5',saved=scenario==='SHRANGE other slot'?28:24;
 // Keep SCRIPT_NAME for the mobile HEIST5 minigun override. Use the stock
 // ATTACH_CHAR_TO_OBJECT and DETACH_CHAR_FROM_CAR against a staged platform.
 const result=await page.evaluate(({saved,enter,exit})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,inv=g.weapons().inventory,p=g.state().player.position;
  const object=r.game.objects.create('cardboardbox',{x:p.x+3,y:-p.z,z:p.y+1},{external:false,missionCleanup:false}).handle;
  const run=(bytes:number[])=>{
   const t=r.start(0,[],{space:Uint8Array.of(...bytes,0x4e,0),mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(109*4,object,true);
   t.run(g.gameTimeMs(),20,0);
  };
  inv.strip();inv.give(saved,17);inv.select(saved);inv.restoreAmmo([[saved,3,14]]);
  r.globals.setInt32(32260,object,true);
  const read=()=>({selected:inv.selected,...inv.ammo.get(inv.selected),saved:inv.owned.has(saved),collision:g.sim.playerCollider.isEnabled()});
  const before=read();
  run(enter);
  const mounted=read();
  run(exit);
  const after=read(),mountedAmmo=r.world.pedWeaponAmmo(1,mounted.selected);
  const fired=inv.fireAtMarker(),remaining=r.world.pedWeaponAmmo(1,after.selected);
  return {before,mounted,after,mountedAmmo,fired,remaining};
 },{saved,enter:[...command(heist?2359991:2733433),...command(heist?2366731:2738009)],exit:command(heist?2366973:2738151)});
 expect(result.before).toEqual({selected:saved,clip:3,reserve:14,saved:true,collision:true});
 expect(result.mounted).toMatchObject({selected:heist?38:22,collision:false,saved:heist||saved===28});
 expect(result.after).toEqual(saved===28?result.before:{selected:heist?38:22,clip:0,reserve:heist?400:17,saved:heist,collision:true});
 expect(result.mountedAmmo).toBe(heist?400:saved===28?0:17);
 expect(result.fired).toBe(true);
 expect(result.remaining).toBe(heist?399:16);
});
