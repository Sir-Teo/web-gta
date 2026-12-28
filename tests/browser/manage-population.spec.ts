import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {readImgEntry,readImgIndex} from '../../src/assets/img';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

test('CARMOD restores the original Idlewood door collision once its placement is clear, in the same script tick',async({page})=>{
 test.setTimeout(180000);
 const file=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const script=await readImgEntry(file,(await readImgIndex(file)).find(e=>e.name.toLowerCase()==='carmod1.scm')!);
 const command=decodeScmInstruction(script,9869);
 expect(command.name).toBe('MANAGE_ALL_POPULATION');
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded,undefined,{timeout:60000});
 await page.evaluate(()=>(window as any).__game.placePlayer(2064,14,1845));
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().garageDoorsSnapshot()
  .some((d:any)=>d.garage==='sprLAe'&&d.taken),undefined,{timeout:60000});
 const result=await page.evaluate(async bytes=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),r=mission.runtime;
  const car=await g.fleet().spawnScriptCar(426,{x:2066,y:14,z:1831.43},Math.PI/2);
  const door=()=>mission.garageDoorsSnapshot().find((d:any)=>d.garage==='sprLAe');
  const {model}=door(),scene=g.terrainForProfiling();
  const [handle,placement]=[...scene.sources].find(([,s]:any)=>s.modelName===model&&s.placement.position[0]>2000);
  const [x,y,z]=placement.placement.position,p={x,y,z};
  const body=g.sim.world.getCollider(handle).parent();
  // No scene stream, simulation or periodic scan between these calls.
  const manage=()=>{
   r.startStreamed(Uint8Array.of(...bytes,0x4e,0)).thread.run(g.gameTimeMs(),20,0);
   return {record:!!door(),taken:door()?.taken??false,mapCollision:body.isEnabled()};
  };
  const open=manage();
  car.car.body.setTranslation({x:p.x,y:p.z,z:-p.y},true);
  g.placePlayer(p.x,p.z+90,-p.y);
  const blocked=manage();
  car.car.body.setTranslation({x:p.x+30,y:p.z,z:-p.y},true);
  const released=manage();
  // CJ's feet are one metre below his native origin. At exactly 80 m a
  // dummy stays a dummy. Inside it, an overlapping car still blocks adoption.
  g.placePlayer(p.x,p.z+79,-p.y);
  const boundary=manage();
  g.placePlayer(p.x,p.z+78,-p.y);
  car.car.body.setTranslation({x:p.x,y:p.z,z:-p.y},true);
  const occupied=manage();
  car.car.body.setTranslation({x:p.x+30,y:p.z,z:-p.y},true);
  const returned=manage();
  return {model,p,open,blocked,released,boundary,occupied,returned};
 },[...script.subarray(9869,command.end)]);
 console.log('CARMOD',result);
 expect(result.open).toEqual({record:true,taken:true,mapCollision:false});
 expect(result.blocked).toEqual(result.open);
 expect(result.released).toEqual({record:false,taken:false,mapCollision:true});
 expect(result.boundary).toEqual(result.released);
 expect(result.occupied).toEqual(result.released);
 expect(result.returned).toEqual(result.open);
});
