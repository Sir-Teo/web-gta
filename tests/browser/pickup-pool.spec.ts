import {expect,test} from '@playwright/test';
import type {ScmPickups} from '../../src/engine/ScmPickups';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('script pickups compete with authored slots, reclaim money before timed items and reject stale references',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const made=await page.evaluate(()=>{
  const g=(window as any).__game,pool:ScmPickups=g.missionForProfiling().runtime.game.pickups;
  const before={scripts:pool.uncollectedCount,active:g.state().pickups.active};
  const at=(i:number)=>({x:2518+i,y:-1680,z:16});
  const handles=[pool.createPickup(1242,5,at(0)),pool.createPickup(1240,4,at(1)),
   pool.createMoneyPickup(at(2),15),pool.createMoneyPickup(at(3),19),
   pool.createMoneyPickup(at(4),21,true),pool.createPickup(1242,22,at(5))];
  return {before,handles};
 });
 expect(made.handles).not.toContain(-1);
 await page.waitForFunction(handles=>{
  const drawn=(window as any).__game.state().pickups.scripted.filter((p:any)=>p.drawn).map((p:any)=>p.id);
  return handles.every(h=>drawn.includes('script:'+h));
 },made.handles,{timeout:15000});
 // Fill and release in a single game tick. No unrelated script should encounter a full pool.
 const result=await page.evaluate(handles=>{
  const g=(window as any).__game,pool:ScmPickups=g.missionForProfiling().runtime.game.pickups;
  const slot=(h:number)=>h&0xffff,protectedRows=pool.all.filter(p=>!p.collected&&![4,5,8].includes(p.type));
  const live=()=>pool.all.filter(p=>!p.collected).map(p=>p.handle);
  const roots=g.render().scene.children.filter((o:any)=>o.position.z===1680&&o.position.y===16&&o.position.x>=2518&&o.position.x<=2523);
  // INITIAL supplies this bribe both in the authored rows and in MAIN.SCM at 251493.
  const bribe=protectedRows.find(p=>p.type===15&&p.position.x===2296&&p.position.y===-1696&&p.position.z===14);
  const original=live(),occupied=new Set(original.map(slot)),filled:number[]=[],victims:number[]=[];
  const before={scripts:original.length,active:g.state().pickups.active};
  const add=()=>pool.createPickup(1242,22,{x:1000+filled.length,y:2000,z:20});
  let last=0,free=0;
  for(let i=0;i<=620;i++){
   last=add();
   if(last===-1)break;
   const old=handles.find(h=>slot(h)===slot(last));
   if(old!==undefined)victims.push(old);
   if(!occupied.has(slot(last)))free++;
   filled.push(last);
  }
  const full=live(),active=g.state().pickups.active;
  const unique=new Set(full.map(slot)).size===full.length&&full.every(h=>slot(h)<620&&(h>>>16)>0);
  const intact=!!bribe&&protectedRows.every(row=>pool.at(row.handle)===row&&pool.validReference(row.handle));
  const invalid=(h:number)=>!pool.exists(h)&&!pool.validReference(h)&&!pool.hasBeenCollected(h);
  const stale=victims.every(h=>invalid(h)&&filled.includes(h+0x10000));
  const removed=handles[5];
  pool.remove(removed);
  const retained=!pool.exists(removed)&&pool.validReference(removed)&&!pool.hasBeenCollected(removed);
  const replacement=add();
  const reused=replacement===removed+0x10000&&invalid(removed)&&pool.validReference(replacement);
  pool.remove(replacement);
  for(const h of [...filled,...handles])pool.remove(h);
  const gone=roots.every((o:any)=>o.parent===null);
  return {before,free,added:filled.length,active,last,unique,intact,victims,stale,retained,reused,roots:roots.length,gone,
   after:pool.uncollectedCount,at:g.gameTimeMs()};
 },made.handles);
 console.log('live pickup slots',made.before,result);
 expect(result).toMatchObject({last:-1,unique:true,intact:true,stale:true,retained:true,reused:true,roots:6,gone:true});
 const [slow,fast,cash1,cash2]=made.handles;
 expect(result.victims).toEqual([cash1,cash2,slow,fast]);
 expect(result.free).toBe(620-result.before.active);
 expect(result.added).toBe(result.free+4);
 expect(result.after).toBe(result.before.scripts-made.handles.length);
 expect(result.active).toBe(620);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1200,result.at);
 const after=await page.evaluate(handles=>{
  const g=(window as any).__game,state=g.state();
  const roots=g.render().scene.children.filter((o:any)=>o.position.z===1680&&o.position.y===16&&o.position.x>=2518&&o.position.x<=2523);
  return {ghosts:state.pickups.scripted.filter((p:any)=>handles.some(h=>p.id==='script:'+h)),roots:roots.length,faults:state.subsystemFaults};
 },made.handles);
 expect(after).toEqual({ghosts:[],roots:0,faults:[]});
 expect(errors).toEqual([]);
});
