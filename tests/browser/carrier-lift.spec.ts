import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('a Hydra rides the moving carrier lift and takes off from the flight deck',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const lift=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.world.setPedCoordinates(1,-1412.93,509,10.2);
  // Use the lift INITIAL placed here. A second platform would block the rising jet.
  const lift=m.runtime.globals.getInt32(5291*4,true);
  m.runtime.game.objects.setPosition(lift,{x:-1414.453,y:516.453,z:9.648});
  return lift as number;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,b=g.scriptObjectViews().bodyOf(h);
  return !g.state().terrainHold&&b&&Math.abs(b.translation().y-9.648)<.01;
 },lift);
 await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling();
  const jet=m.vehicles.create(520,{x:-1416.47,y:518.36,z:10.2},270);
  await m.vehicles.whenSettled(jet);
  m.runtime.world.warpPedIntoCar(1,jet);
 });
 await page.waitForFunction(()=>(window as any).__game.fleet().occupiedPlane?.grounded);
 // The second carrier lift, MANSIO2 at PC byte 2486009, rises 5 cm each script tick.
 const op=(name:string,...args:number[])=>{const id=scmOpcode(name);return [id&255,id>>8,...args];};
 const float=(n:number)=>{const b=Buffer.alloc(4);b.writeFloatLE(n);return [6,...b];};
 const step=[...op('WAIT',4,0),...op('SLIDE_OBJECT',1,lift&255,lift>>8&255,lift>>16&255,lift>>>24,
  ...float(-1414.453),...float(516.453),...float(16.688),...float(.05),...float(.05),...float(.05),4,0)];
 const code=[...Array(142).fill(step).flat(),...op('WAIT',1,0x60,0xea,0,0)];
 await page.evaluate(code=>{(window as any).__game.missionForProfiling().runtime.start(0,[],{mission:true,space:Uint8Array.from(code)});},code);
 await page.waitForFunction(h=>(window as any).__game.scriptObjectViews().bodyOf(h).translation().y>16.68,lift);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,a=g.fleet().occupiedPlane;
  return {time:g.gameTimeMs(),height:a.altitude,up:a.gearUp,grounded:a.grounded,...a.body.translation()};
 });
 const deck=await read();
 expect(deck).toMatchObject({up:false,grounded:true});
 expect(deck.y).toBeCloseTo(19,0);
 expect(deck.height).toBeCloseTo(1.8,0);
 const exit=await page.evaluate(()=>(window as any).__game.fleet().occupiedPlane.exitFoot());
 expect(exit?.y).toBeCloseTo(17.27,0);
 await page.keyboard.down('KeyW');
 try{await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+3000,deck.time);}
 finally{await page.keyboard.up('KeyW');}
 const air=await read();
 expect(air.y).toBeGreaterThan(deck.y+2);
 expect(air).toMatchObject({up:false,grounded:false});
});
