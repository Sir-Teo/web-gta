import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstructions,readScmHeader} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

test('STEAL4 0815 wakes closed cargo at the current script position before the next render',async({page})=>{
 test.setTimeout(90000);
 const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const block=readScmHeader(main).missions[69];
 const site=decodeScmInstructions(main,block.start,block.end).find(op=>op.opcode===0x815)!;
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;});
 const handles=await page.evaluate(()=>{
  const o=(window as any).__game.missionForProfiling().runtime.game.objects;
  const box=(x:number)=>o.create(2932,{x,y:82,z:35},{external:false,missionCleanup:false}).handle as number;
  return {warm:box(-1595),incoming:box(-1695),outgoing:box(-1585)};
 });
 await page.waitForFunction(ids=>ids.every(h=>(window as any).__game.scriptObjectViews().bodyOf(h)?.isKinematic()),Object.values(handles));
 const result=await page.evaluate(({handles,code,vars})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,o=r.game.objects,v=g.scriptObjectViews();
  const {warm,incoming,outgoing}=handles;
  // Both loaded colliders still have their previous positions when the crane command runs.
  o.setPosition(incoming,{x:-1575,y:82,z:35});
  o.setPosition(outgoing,{x:-1695,y:82,z:35});
  const cold=o.create(2932,{x:-1585,y:82,z:35},{external:false,missionCleanup:false}).handle;
  const mover=o.create(2932,{x:-1710,y:82,z:55},{external:false,missionCleanup:false}).handle;
  const before={view:v.views.has(cold),incoming:v.bodyOf(incoming).translation().x,outgoing:v.bodyOf(outgoing).translation().x};
  const [h,x,y,z]=vars,saved=vars.map(k=>r.globals.getInt32(k,true));
  r.globals.setInt32(h,mover,true);r.globals.setFloat32(x,-1585.75,true);
  r.globals.setFloat32(y,82,true);r.globals.setFloat32(z,55,true);
  const run=r.start(0,[],{space:new Uint8Array([...code,0x4e,0])}).thread.run(0,5,.5);
  vars.forEach((k,i)=>r.globals.setInt32(k,saved[i],true));
  const ids={cold,warm,incoming,outgoing,mover},body=v.bodyOf(incoming);
  return {before,run,ids,moved:o.at(mover).position,velocity:o.at(mover).velocity,
   incomingX:body.translation().x,incomingSpeed:{...body.linvel()},
   states:Object.fromEntries(Object.entries(ids).map(([key,id])=>[key,{fixed:o.at(id).isStatic,dynamic:v.bodyOf(id)?.isDynamic()??false}]))};
 },{handles,code:Array.from(main.subarray(site.offset,site.end)),vars:site.parameters.map(p=>Number(p.value))});
 console.log('STEAL4 cargo',site.offset,JSON.stringify(result));
 expect(result).toMatchObject({before:{view:false,incoming:-1695,outgoing:-1585},run:'terminated',
  incomingX:-1575,incomingSpeed:{x:0,y:0,z:0},
  moved:{x:-1585.75,y:82,z:55},velocity:{x:1,y:0,z:0},states:{
   cold:{fixed:false,dynamic:false},warm:{fixed:false,dynamic:true},incoming:{fixed:false,dynamic:true},
   outgoing:{fixed:true,dynamic:false},mover:{fixed:true,dynamic:false},
  }});
 await page.waitForFunction(ids=>{
  const g=(window as any).__game,v=g.scriptObjectViews();
  return ids.every(id=>v.bodyOf(id)?.isDynamic()&&v.bodyOf(id).translation().y<34.75);
 },[result.ids.cold,handles.warm,handles.incoming]);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
