import {expect,type Page} from '@playwright/test';
import {visit} from './countryside';

export function casino(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,{game}=r;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const threads=['MOB_VEG','CASINO'].map(name=>r.active.filter(({thread:t}:any)=>t.name===name).length);
  const sprite=(n:number)=>{
   const marker=game.radar.traces[game.radar.index(at(n))];
   return marker?.tracking?marker.sprite:0;
  };
  return {stage:at(2388),call:at(5648),answered:at(5656),line:at(5684),done:at(5612),busy:r.playerOnAMission(),
   threads,stat:game.stats.get(327),marker:sprite(2328),disc:sprite(6936),saves:at(3540),
   garage:game.garages.garages[game.garages.numberByName('VECMOD')]?.inactive===false,
   ranch:game.pickups.at(at(3524))?.position};
 });
}

export async function visitFourDragons(page:Page,id:84|85|86|87,setup:string){
 expect(await casino(page)).toMatchObject({marker:44,stage:id===87?6:id-84,done:1,threads:[1,1]});
 await enterCasino(page,'TRICAS',2026.6,1007.74,id===87?'CASINO7':'CASINO'+(id-83),id,setup);
}

export async function visitCaligulas(page:Page,id:89|90|91,setup:string){
 expect(await casino(page)).toMatchObject({marker:25,stage:id===91?7:id-85,done:1,threads:[1,1]});
 await enterCasino(page,'MAFCAS',2187.285,1678.46,id===91?'CASINO9':'CASINO'+(id-84),id,setup);
}

async function enterCasino(page:Page,entrance:string,x:number,y:number,name:string,id:number,setup:string){
 const door=await page.evaluate(target=>{
  const g=(window as any).__game;
  const nearby=g.entryExits().pool.filter((e:any)=>e.area===0).map((e:any)=>{
   const x=(e.rect[0]+e.rect[2])/2,y=(e.rect[1]+e.rect[3])/2;
   return {name:e.name,x,y,z:e.entranceZ-.95,d:Math.hypot(x-target.x,y-target.y)};
  }).sort((a:any,b:any)=>a.d-b.d);
  return nearby[0];
 },{x,y});
 console.log('Door',door);
 expect(door.name).toBe(entrance);
 expect(door.d).toBeLessThan(25);
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x+8,y,z+3),door);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(({x,y,z})=>(window as any).__game.placePlayer(x,z,-y),door);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return g.missionForProfiling().runtime.game.currentArea!==0&&!g.entryExits().active&&!s.terrainHold&&s.player.grounded;
 },undefined,{timeout:30000});
 const point=await page.evaluate(()=>{
  const g=(window as any).__game,{game,globals}=g.missionForProfiling().runtime;
  const trace=game.radar.traces[game.radar.index(globals.getUint32(2328,true))];
  return trace.position;
 });
 console.log('Casino contact',point);
 await visit(page,name,point,id,setup);
}
