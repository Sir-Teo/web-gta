import {expect,test} from '@playwright/test';
import {startAtPine} from './angelPine';
import {stopDrawing} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390},screenshot:'off'});

for(const piece of [9,3])test(`Badlands 09A8 ${piece===9?'rejects the damaged evidence':'allows the torso branch to turn in proof'}`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await startAtPine(page,13);
 // Use the existing Angel Pine checkpoint and the live BCRASH contact. Only
 // shorten travel to the mission's markers. BCRASH1 creates its own witness.
 const stage=await page.evaluateHandle(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const active=()=>r.active.find(({thread:t}:any)=>t.name==='BCRASH1')?.thread;
  const integer=(offset:number)=>r.globals.getInt32(offset,true);
  const local=(index:number)=>r.missionLocals.getInt32(index*4,true);
  const marker=(handle:number)=>r.game.radar.traces[r.game.radar.index(handle)]?.position;
  const visit=(index?:number)=>{
   const {x,y,z}=marker(index===undefined?integer(1936):local(index));
   w.setPedCoordinates(1,x,y,z);
  };
  const checks:{offset:number;missing:boolean}[]=[];
  const state=()=>({
   firstMarker:!!active()&&integer(27860)===-1&&!!marker(local(65)),
   active:!!active(),stage:integer(27860),control:m.playerControl,passes:r.game.stats.get(147),progress:integer(1972),
   cue:r.game.messages.briefs[0]?.key,failed:r.game.messages.big.some((line:any[])=>line.some(msg=>msg?.key==='M_FAIL')),
   title:r.game.missionPassedKey,checks,errors:m.gaveUp,skipped:[...m.skipped.values()],faults:g.state().subsystemFaults,
  });
  const hit=(part:number)=>{
   const h=local(284),ped=m.peds.entity(h),before=w.pedHeadIsMissing(h),health=ped.health;
   const accepted=!!g.pedestrians().damageCollider(ped.collider.handle,200,{x:0,z:1},'bullet',{weapon:34,piece:part,byPlayer:true});
   // Convert the mission thread's offset back to main.scm (BCRASH1 starts
   // at 1190771). Observe both 09A8 sites without changing either result.
   const read=w.pedHeadIsMissing.bind(w);
   w.pedHeadIsMissing=(who:number)=>{
    const missing=read(who),t=active();
    if(t&&who===h&&checks.length<4)checks.push({offset:1190771+t.currentInstruction.offset-t.base,missing});
    return missing;
   };
   return {accepted,health,before,after:ped.health,missing:read(h)};
  };
  return {visit,state,hit};
 });
 const read=()=>stage.evaluate(({state})=>state());
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.active.some(({thread}:any)=>thread.name==='BCRASH')&&r.game.radar.index(r.globals.getInt32(1936,true))>=0;
 });
 await stage.evaluate(({visit})=>visit());
 await expect.poll(read,{timeout:30000}).toMatchObject({firstMarker:true,control:true,stage:-1,passes:27});
 await stage.evaluate(({visit})=>visit(65));
 await expect.poll(read,{timeout:20000}).toMatchObject({active:true,stage:0});
 await stage.evaluate(({visit})=>visit(64));
 await expect.poll(read,{timeout:45000}).toMatchObject({active:true,control:true,stage:1});
 await stopDrawing(page);
 const hit=await stage.evaluate(({hit},part)=>hit(part),piece);
 console.log('Badlands accepted damage',piece,hit);
 expect(hit.health).toBeGreaterThan(0);
 expect(hit).toMatchObject({accepted:true,before:false,after:0});
 await expect.poll(async()=>!!(await read()).checks.length).toBe(true);
 const branch=await read();
 console.log('Badlands decision',JSON.stringify(branch));
 expect(hit.missing).toBe(piece===9);
 expect(branch.checks[0]).toEqual({offset:1202074,missing:piece===9});
 if(piece===9){
  await expect.poll(read).toMatchObject({active:false,cue:'BCR1_09',failed:true,passes:27,progress:0});
 }else{
  await expect.poll(read).toMatchObject({active:true,stage:7,failed:false,cue:'BCR1_10',checks:expect.arrayContaining([{offset:1202584,missing:false}])});
  // Supply only the camera's subject match, without creating an image. The
  // mission must consume the mark and create the proof hand-in itself.
  await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   const witness=m.peds.entity(m.runtime.missionLocals.getInt32(284*4,true));
   g.pedestrians().markPhotographed((_:unknown,__:unknown,id:number)=>id===witness.collider.handle);
  });
  await expect.poll(read).toMatchObject({active:true,stage:8,cue:'BCR1_17'});
  await stage.evaluate(({visit})=>visit(66));
  await expect.poll(read,{timeout:20000}).toMatchObject({active:false,title:'BCRASH1',passes:28,progress:1,failed:false});
 }
 const outcome=await read();
 console.log('Badlands outcome',JSON.stringify(outcome));
 expect(outcome).toMatchObject({errors:[],skipped:[],faults:[]});
 expect(errors).toEqual([]);
});
