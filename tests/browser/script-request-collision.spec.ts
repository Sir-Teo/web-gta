import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {installTerrainReplyGate} from './terrainReplyGate';

const runway={x:321.52,y:2502.31,z:17.5,area:0};
const room={x:958.7,y:2117.2,z:1010.031,area:1};
type Point=typeof runway;

async function start(page:Page){
 await installTerrainReplyGate(page,{watchCollision:true});
 await page.addInitScript(()=>{
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:720}}));
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:45000});
 await expect.poll(()=>page.evaluate(()=>{
  const game=(window as any).__game,s=game.state();
  return !!game.missionForProfiling()&&s.player.grounded&&s.following?.pending===null&&!game.sceneForProfiling().installingScene;
 }),{timeout:45000}).toBe(true);
 await page.evaluate(()=>{
  const game=(window as any).__game,runtime=game.missionForProfiling().runtime,gate=(window as any).terrainReplyGate;
  for(const slot of [...runtime.active])if(slot.thread.base>0)runtime.terminateAllWithName(slot.thread.name);
  gate.holdCollision=true;
  (window as any).originalCollisionScene=game.terrainForProfiling();
  (window as any).originalCollisionHandles=new Set(game.terrainForProfiling().sources.keys());
 });
}

async function request(page:Page,{x,y,area}:Point){
 const command=Buffer.alloc(12);
 command.writeUInt16LE(scmOpcode('REQUEST_COLLISION'));
 for(const [index,value] of [x,y].entries()){command[2+5*index]=6;command.writeFloatLE(value,3+5*index);}
 const opcode=scmOpcode('SET_AREA_VISIBLE'),setArea=(value:number)=>[opcode&255,opcode>>8,4,value];
 return page.evaluate(code=>{
  const runtime=(window as any).__game.missionForProfiling().runtime;
  return runtime.start(0,[],{space:Uint8Array.from(code)}).id as number;
 },[...setArea(area),...command,...setArea(0),1,0,1,0x60,0xea,0,0]); // Leave the thread waiting after REQUEST_COLLISION.
}

const state=(page:Page,{x,y,z}:Point)=>page.evaluate(({x,y,z})=>{
 const game=(window as any).__game,scene=game.terrainForProfiling(),s=game.state(),gate=(window as any).terrainReplyGate;
 return {floor:game.groundAt(x,-y,z+2) as number|null,ready:game.sim.collisionLoaded(x,-y) as boolean,
  sameScene:scene===(window as any).originalCollisionScene,held:s.terrainHold as boolean,area:scene.area as number,
  grounded:s.player.grounded as boolean,clock:game.gameTimeMs() as number,
  replies:gate.replies.map(({id}:{id:number})=>id) as number[],requests:gate.collisionRequests as {id:number;point:{x:number;y:number;area:number}}[]};
},{x,y,z});
const release=(page:Page,error?:string)=>page.evaluate(error=>(window as any).terrainReplyGate.release(error),error);
const move=(page:Page,{x,y,z,area}:Point)=>page.evaluate(({x,y,z,area})=>{
 const runtime=(window as any).__game.missionForProfiling().runtime;
 runtime.game.currentArea=area;runtime.world.setPedAreaVisible(1,area);runtime.world.setPedCoordinates(1,x,y,z);
},{x,y,z,area});

test('REQUEST_COLLISION prepares remote ground without holding gameplay or replacing scenery',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 const get=()=>state(page,runway);
 expect(await get()).toMatchObject({floor:null,ready:false,sameScene:true,area:0,held:false});
 const thread=await request(page,runway);
 await expect.poll(async()=>(await get()).replies.length,{timeout:30000}).toBe(1);
 const before=await get();
 expect(await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.active.find((slot:{id:number})=>slot.id===id)?.thread.ip,thread)).toBeGreaterThan(16);
 await request(page,runway);
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(before.clock+100);
 expect(await get()).toMatchObject({floor:null,ready:false,sameScene:true,held:false,requests:before.requests});

 await release(page,'Collision archive download interrupted.');
 await expect.poll(async()=>(await get()).replies.length,{timeout:20000}).toBe(1);
 const retry=await get();
 expect(retry.replies[0]).toBeLessThan(before.replies[0]);
 expect(retry).toMatchObject({floor:null,sameScene:true,held:false});
 await release(page);
 await expect.poll(async()=>(await get()).ready,{timeout:30000}).toBe(true);
 const loaded=await get();
 expect(loaded).toMatchObject({sameScene:true,held:false,area:0,grounded:true});
 expect(loaded.floor).toBeGreaterThan(14);expect(loaded.floor).toBeLessThan(17);

 // The ordinary scene owns the same runway placements once the player reaches it.
 const supplemental=await page.evaluate(({x,y})=>{
  const w=window as any,scene=w.__game.terrainForProfiling();
  return [...scene.sources].filter(([handle,record])=>!w.originalCollisionHandles.has(handle)&&record.placement&&
   Math.hypot(record.placement.position[0]-x,record.placement.position[1]-y)<=50).map(([handle])=>handle);
 },runway);
 expect(supplemental.length).toBeGreaterThan(0);
 await move(page,runway);
 await expect.poll(async()=>{const s=await get();return !s.sameScene&&!s.held&&s.grounded&&s.floor;},{timeout:30000}).toBeCloseTo(loaded.floor!,2);
 expect(await page.evaluate(handles=>handles.every(handle=>!(window as any).__game.terrainForProfiling().sources.has(handle)),supplemental)).toBe(true);
 expect(errors).toEqual([]);
});

test('collision requested for another area stays out of the active exterior physics',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await start(page);
 const get=()=>state(page,room);
 await request(page,room);
 await expect.poll(async()=>(await get()).replies.length,{timeout:30000}).toBe(1);
 const before=await get();
 expect(before.requests[0].point.area).toBe(room.area);
 await release(page);
 await expect.poll(async()=>(await get()).clock).toBeGreaterThan(before.clock+500);
 expect(await get()).toMatchObject({floor:null,ready:false,sameScene:true,held:false,area:0});
 await move(page,room);
 await expect.poll(async()=>{
  const s=await get();return s.area===room.area&&s.grounded&&s.ready&&s.floor!==null&&s.floor>1000;
 },{timeout:30000}).toBe(true);
 expect(errors).toEqual([]);
});
